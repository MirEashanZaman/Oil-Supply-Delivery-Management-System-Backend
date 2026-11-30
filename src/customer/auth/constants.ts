const FALLBACK_DEV_JWT_SECRET =
    'petroleum_secure_enterprise_jwt_secret_key_2026_x89f_oil_supply_prod';

function resolveJwtSecret(): string {
    const envSecret = process.env.JWT_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
        return envSecret;
    }
    if (process.env.NODE_ENV === 'production') {
        console.warn(
            '[Security] WARNING: JWT_SECRET environment variable is not set or shorter than 16 characters in production. Using fallback key; configure JWT_SECRET immediately.',
        );
    }
    return envSecret || FALLBACK_DEV_JWT_SECRET;
}

export const jwtConstants = {
    secret: resolveJwtSecret(),
};
