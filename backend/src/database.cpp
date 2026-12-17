#include "comerit/database.hpp"

#include <algorithm>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>

namespace comerit {

Database::Database()
    : connection_(PQconnectdb("connect_timeout=5 application_name=comerit"), &PQfinish)
{
    // libpq reads PGHOST, PGDATABASE, PGUSER and PGPASSWORD from environment variables.
    // Connection credentials are never included in API responses.
    if (!connection_ || PQstatus(connection_.get()) != CONNECTION_OK) {
        throw DatabaseError("Could not connect to the database.");
    }
    if (PQsetClientEncoding(connection_.get(), "UTF8") != 0) {
        throw DatabaseError("Could not select UTF-8 for the database connection.");
    }
}

QueryResult Database::query(const std::string& sql, const std::vector<std::string>& values)
{
    std::vector<const char*> parameters;
    parameters.reserve(values.size());
    for (const auto& value : values) {
        parameters.push_back(value.c_str());
    }

    QueryResult result(PQexecParams(
        connection_.get(), sql.c_str(), static_cast<int>(parameters.size()),
        nullptr, parameters.empty() ? nullptr : parameters.data(), nullptr, nullptr, 0), &PQclear);

    if (!result || (PQresultStatus(result.get()) != PGRES_TUPLES_OK &&
                    PQresultStatus(result.get()) != PGRES_COMMAND_OK)) {
        throw DatabaseError("The database query failed.");
    }
    return result;
}

void Database::execute_script(const std::string& sql)
{
    // Only the project's own migration scripts belong here, never user-supplied text.
    QueryResult result(PQexec(connection_.get(), sql.c_str()), &PQclear);
    if (!result || (PQresultStatus(result.get()) != PGRES_COMMAND_OK &&
                    PQresultStatus(result.get()) != PGRES_TUPLES_OK)) {
        throw DatabaseError("Could not run the database migration script.");
    }
}

void apply_migrations()
{
    Database db;
    // This connection-level lock is also released if the program throws an exception.
    db.query("SELECT pg_advisory_lock(81616001)");
    db.query("CREATE TABLE IF NOT EXISTS schema_migrations ("
             "version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");

    const char* configured_directory = std::getenv("COMERIT_MIGRATIONS_DIR");
    const std::filesystem::path directory = configured_directory
        ? configured_directory : "database/migrations";
    std::vector<std::filesystem::path> files;
    for (const auto& entry : std::filesystem::directory_iterator(directory)) {
        if (entry.is_regular_file() && entry.path().extension() == ".sql") {
            files.push_back(entry.path());
        }
    }
    std::sort(files.begin(), files.end());

    if (files.empty()) {
        throw DatabaseError("No migration files were found.");
    }

    for (const auto& file : files) {
        const auto version = file.filename().string();
        const auto previous = db.query("SELECT 1 FROM schema_migrations WHERE version = $1", {version});
        if (PQntuples(previous.get()) != 0) {
            continue;
        }
        std::ifstream input(file);
        if (!input) {
            throw DatabaseError("Could not read a migration file.");
        }
        const std::string script((std::istreambuf_iterator<char>(input)), std::istreambuf_iterator<char>());
        db.query("BEGIN");
        try {
            db.execute_script(script);
            db.query("INSERT INTO schema_migrations(version) VALUES ($1)", {version});
            db.query("COMMIT");
            std::cout << "Database migration completed: " << version << '\n';
        } catch (...) {
            db.query("ROLLBACK");
            throw;
        }
    }
    db.query("SELECT pg_advisory_unlock(81616001)");
}

} // namespace comerit
