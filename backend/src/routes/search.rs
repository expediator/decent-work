use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use crate::AppState;

#[derive(Deserialize)]
pub struct SearchQuery {
    pub q: String,
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(web::resource("/search").route(web::get().to(full_text_search)));
}

async fn full_text_search(
    state: web::Data<AppState>,
    query: web::Query<SearchQuery>,
) -> impl Responder {
    let q = format!("%{}%", query.q);
    let rows = sqlx::query!(
        r#"
        SELECT id::text, title, 'job' as "result_type!", budget
        FROM jobs
        WHERE title ILIKE $1 OR description ILIKE $1
        AND status = 'OPEN'
        ORDER BY created_at DESC
        LIMIT 20
        "#,
        q
    )
    .fetch_all(&state.db)
    .await;

    match rows {
        Ok(results) => HttpResponse::Ok().json(serde_json::json!({ "results": results })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
    }
}
