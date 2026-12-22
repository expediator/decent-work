use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use crate::AppState;

#[derive(Debug, Serialize)]
pub struct UserProfile {
    pub id: Uuid,
    pub wallet_address: String,
    pub username: Option<String>,
    pub bio: Option<String>,
    pub skill_tags: Vec<String>,
    pub hourly_rate_usd: Option<i32>,
    pub total_jobs_completed: i64,
    pub avg_rating: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProfileBody {
    pub username: Option<String>,
    pub bio: Option<String>,
    pub skill_tags: Option<Vec<String>>,
    pub hourly_rate_usd: Option<i32>,
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::resource("/users/{wallet}")
            .route(web::get().to(get_profile))
            .route(web::patch().to(update_profile))
    );
}

async fn get_profile(
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> impl Responder {
    let wallet = path.into_inner();
    let row = sqlx::query!(
        r#"
        SELECT u.id, u.wallet_address, u.username, u.bio,
               u.skill_tags, u.hourly_rate_usd,
               COUNT(DISTINCT j.id) FILTER (WHERE j.status = 'COMPLETED') as "total_jobs_completed!",
               AVG(r.rating) as avg_rating
        FROM users u
        LEFT JOIN jobs j ON j.client_id = u.id
        LEFT JOIN reviews r ON r.reviewee_id = u.id
        WHERE u.wallet_address = $1
        GROUP BY u.id
        "#,
        wallet
    )
    .fetch_optional(&state.db)
    .await;

    match row {
        Ok(Some(r)) => HttpResponse::Ok().json(UserProfile {
            id: r.id,
            wallet_address: r.wallet_address,
            username: r.username,
            bio: r.bio,
            skill_tags: r.skill_tags.unwrap_or_default(),
            hourly_rate_usd: r.hourly_rate_usd,
            total_jobs_completed: r.total_jobs_completed,
            avg_rating: r.avg_rating.map(|v| (v * 10.0).round() / 10.0),
        }),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({ "error": "user not found" })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}

async fn update_profile(
    state: web::Data<AppState>,
    path: web::Path<String>,
    body: web::Json<UpdateProfileBody>,
) -> impl Responder {
    let wallet = path.into_inner();
    let result = sqlx::query!(
        r#"
        UPDATE users SET
            username = COALESCE($2, username),
            bio = COALESCE($3, bio),
            skill_tags = COALESCE($4, skill_tags),
            hourly_rate_usd = COALESCE($5, hourly_rate_usd),
            updated_at = NOW()
        WHERE wallet_address = $1
        RETURNING id
        "#,
        wallet,
        body.username.as_deref(),
        body.bio.as_deref(),
        body.skill_tags.as_deref(),
        body.hourly_rate_usd
    )
    .fetch_optional(&state.db)
    .await;

    match result {
        Ok(Some(_)) => HttpResponse::Ok().json(serde_json::json!({ "ok": true })),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({ "error": "user not found" })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}
