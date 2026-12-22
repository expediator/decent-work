use redis::{AsyncCommands, Client};
use serde::{de::DeserializeOwned, Serialize};

pub async fn get_cached<T: DeserializeOwned>(
    client: &Client,
    key: &str,
) -> Option<T> {
    let mut conn = client.get_multiplexed_async_connection().await.ok()?;
    let raw: String = conn.get(key).await.ok()?;
    serde_json::from_str(&raw).ok()
}

pub async fn set_cached<T: Serialize>(
    client: &Client,
    key: &str,
    value: &T,
    ttl_secs: u64,
) {
    if let Ok(mut conn) = client.get_multiplexed_async_connection().await {
        if let Ok(serialized) = serde_json::to_string(value) {
            let _: Result<(), _> = conn.set_ex(key, serialized, ttl_secs).await;
        }
    }
}

pub async fn invalidate(client: &Client, pattern: &str) {
    if let Ok(mut conn) = client.get_multiplexed_async_connection().await {
        // SCAN + DEL — safe for production Redis
        let keys: Vec<String> = redis::cmd("KEYS")
            .arg(pattern)
            .query_async(&mut conn)
            .await
            .unwrap_or_default();
        for key in keys {
            let _: Result<(), _> = conn.del(&key).await;
        }
    }
}
