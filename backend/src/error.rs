use actix_web::HttpResponse;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
    #[error("not found")]
    NotFound,
    #[error("bad request: {0}")]
    BadRequest(String),
}

impl actix_web::ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        match self {
            AppError::Db(e)         => HttpResponse::InternalServerError().json(serde_json::json!({ "error": e.to_string() })),
            AppError::NotFound      => HttpResponse::NotFound().json(serde_json::json!({ "error": "not found" })),
            AppError::BadRequest(m) => HttpResponse::BadRequest().json(serde_json::json!({ "error": m })),
        }
    }
}
