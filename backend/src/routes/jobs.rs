use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};
use crate::AppState;

#[derive(Debug, Serialize, Deserialize)]
pub struct JobRow {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub budget: f64,
    pub skills: Vec<String>,
    pub deadline: DateTime<Utc>,
    pub status: String,
    pub client_wallet: String,
    pub chain_job_id: Option<i32>,
    pub ipfs_cid: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct JobQuery {
    pub q: Option<String>,
    pub skill: Option<String>,
    pub page: Option<i64>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct CreateJobBody {
    pub title: String,
    pub description: String,
    pub budget: f64,
    pub skills: Vec<String>,
    pub deadline: DateTime<Utc>,
    pub wallet_address: String,
    pub ipfs_cid: Option<String>,
    pub chain_job_id: Option<i32>,
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::resource("/jobs")
            .route(web::get().to(list_jobs))
            .route(web::post().to(create_job))
    )
    .service(
        web::resource("/jobs/{id}")
            .route(web::get().to(get_job))
    );
}

async fn list_jobs(
    state: web::Data<AppState>,
    query: web::Query<JobQuery>,
) -> impl Responder {
    let page  = query.page.unwrap_or(1).max(1);
    let limit = 20i64;
    let offset = (page - 1) * limit;

    // Try Redis cache for simple list first
    let mut redis_conn = match state.redis.get_multiplexed_async_connection().await {
        Ok(c) => Some(c),
        Err(_) => None,
    };

    let cache_key = format!("jobs:list:{}:{}", page, query.skill.as_deref().unwrap_or("all"));
    if let Some(ref mut conn) = redis_conn {
        use redis::AsyncCommands;
        if let Ok(cached) = conn.get::<_, String>(&cache_key).await {
            return HttpResponse::Ok()
                .content_type("application/json")
                .body(cached);
        }
    }

    let rows = sqlx::query_as!(
        JobRow,
        r#"
        SELECT j.id, j.title, j.description, j.budget, j.skills,
               j.deadline, j.status, u.wallet_address as client_wallet,
               j.chain_job_id, j.ipfs_cid, j.created_at
        FROM jobs j
        JOIN users u ON u.id = j.client_id
        WHERE j.status = 'OPEN'
          AND ($1::text IS NULL OR j.skills @> ARRAY[$1::text])
          AND ($2::text IS NULL OR j.title ILIKE '%' || $2 || '%')
        ORDER BY j.created_at DESC
        LIMIT $3 OFFSET $4
        "#,
        query.skill.as_deref(),
        query.q.as_deref(),
        limit,
        offset
    )
    .fetch_all(&state.db)
    .await;

    match rows {
        Ok(jobs) => {
            let body = serde_json::json!({ "jobs": jobs, "page": page });
            let body_str = body.to_string();
            if let Some(ref mut conn) = redis_conn {
                use redis::AsyncCommands;
                let _: Result<(), _> = conn.set_ex(&cache_key, &body_str, 60).await;
            }
            HttpResponse::Ok().json(body)
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}

async fn get_job(
    state: web::Data<AppState>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let id = path.into_inner();
    let row = sqlx::query_as!(
        JobRow,
        r#"
        SELECT j.id, j.title, j.description, j.budget, j.skills,
               j.deadline, j.status, u.wallet_address as client_wallet,
               j.chain_job_id, j.ipfs_cid, j.created_at
        FROM jobs j
        JOIN users u ON u.id = j.client_id
        WHERE j.id = $1
        "#,
        id
    )
    .fetch_optional(&state.db)
    .await;

    match row {
        Ok(Some(job)) => HttpResponse::Ok().json(job),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({ "error": "job not found" })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}

async fn create_job(
    state: web::Data<AppState>,
    body: web::Json<CreateJobBody>,
) -> impl Responder {
    // Upsert user
    let user_id = sqlx::query_scalar!(
        "INSERT INTO users (id, wallet_address) VALUES (gen_random_uuid(), $1)
         ON CONFLICT (wallet_address) DO UPDATE SET wallet_address = EXCLUDED.wallet_address
         RETURNING id",
        body.wallet_address
    )
    .fetch_one(&state.db)
    .await;

    match user_id {
        Ok(uid) => {
            let job = sqlx::query!(
                r#"
                INSERT INTO jobs (id, title, description, budget, skills, deadline, client_id, status, ipfs_cid, chain_job_id)
                VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'OPEN', $7, $8)
                RETURNING id
                "#,
                body.title,
                body.description,
                body.budget,
                &body.skills,
                body.deadline,
                uid,
                body.ipfs_cid.as_deref(),
                body.chain_job_id
            )
            .fetch_one(&state.db)
            .await;

            match job {
                Ok(r) => HttpResponse::Created().json(serde_json::json!({ "id": r.id })),
                Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
            }
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}
