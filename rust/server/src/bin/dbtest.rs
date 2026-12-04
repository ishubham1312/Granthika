use granthika_server::config::Settings;
use granthika_server::db::Db;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter("granthika_server=debug")
        .init();
    let settings = Settings::load();
    println!(
        "server={} port={} db={} user={} dsn={:?}",
        settings.server, settings.port, settings.database, settings.username, settings.dsn
    );
    let db = Db::new(&settings);
    let version = db.scalar("SELECT @@VERSION", &[]).await?;
    println!("version={version:?}");
    let rows = db
        .query("SELECT TOP 5 UserId, U_Name, GroupID FROM UserDetail ORDER BY UserId", &[])
        .await?;
    println!("users={}", serde_json::to_string_pretty(&rows)?);
    let row = db
        .query_one(
            "SELECT TOP 1 U_Name, LEN(U_Pass) AS pass_len, CASE WHEN U_Pass LIKE 'G2$%' THEN 'modern' ELSE 'legacy' END AS pass_scheme FROM UserDetail WHERE U_Name = @P1",
            &[granthika_server::db::SqlParam::Str("SuperUser".into())],
        )
        .await?;
    println!("superuser={}", serde_json::to_string_pretty(&row)?);
    Ok(())
}
