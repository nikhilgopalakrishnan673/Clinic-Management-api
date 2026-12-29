# Clinic Management API

Backend for a clinic: patients manage their health profile, request appointments and upload
medical reports; doctors handle requests and write notes.

**Stack:** Node.js 20+, Express 5, MySQL 8, Multer, JWT, Zod, Nodemailer.

## Setup

1. Install Node.js 20+ and MySQL 8, then:
   ```bash
   npm install
   cp .env.example .env
   ```
2. In `.env`, set `DB_USER`, `DB_PASSWORD` and a `JWT_SECRET` of at least 32 characters.
3. Create the database and tables, then start the server:
   ```bash
   npm run migrate
   npm start
   ```

The API runs on http://localhost:3000.

To load the schema by hand instead: create a database, then run `mysql -u root -p clinic < db/schema.sql`.

### Docker

```bash
cp .env.example .env   # set JWT_SECRET
docker compose up --build
```

This starts MySQL, creates the tables and runs the API on port 3000.

### Email

With `SMTP_HOST` empty, emails are printed to the server console. Fill in the `SMTP_*` values to send real mail.

## Documentation

- Swagger UI: http://localhost:3000/api-docs (source: `swagger.yaml`)
- Postman: import `postman_collection.json` and run the requests from top to bottom.
  Choose a file in the upload request first.

## Project layout

```
src/
  config/      environment and database pool
  middleware/  authentication, validation, uploads, errors
  routes/      one file per resource
  services/    access rule and email
db/schema.sql  database schema
scripts/       migration
```

## Design decisions

- One access rule (`services/access.js`): a doctor sees a patient's profile and reports only
  with an `ACCEPTED` or `COMPLETED` appointment with that patient.
- Status changes are a single conditional `UPDATE`, so concurrent requests cannot both apply.
- Email is sent after the change is saved and its errors are only logged.
- Uploads get random file names, and their content is checked, not just the extension.

## Assumptions

- Doctors with access may view and download reports; only the patient uploads or deletes them.
- Only the assigned doctor writes notes, while the appointment is `ACCEPTED`. Notes are read by
  that doctor and the patient.
- Appointment dates must be in the future and include a time zone. Times are stored in UTC.

## Possible improvements

Automated tests, rate limiting on login, pagination, refresh tokens, a mail queue with retries
and cloud file storage.
