# MyPocket 2.0 Mobile App (`new-app`)

Mobile client targeting the MyPocket 2.0 `/api/v1` backend using device bearer authentication (`X-Client-Type: device`).

## Authentication Flow
- `POST /api/v1/auth/login` with header `X-Client-Type: device` returns `{ user, accessToken, refreshToken }`.
- Store tokens in Android Keystore / EncryptedSharedPreferences (never plain shared preferences).
- Refresh via `POST /api/v1/auth/refresh` with `{ refreshToken }` in the request body.
