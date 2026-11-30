import { MulterError } from 'multer';
import { extname, basename, join } from 'path';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';

export const ALLOWED_IMAGE_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/jpg',
];

export function sendSafeUploadedImage(name: string, res: any) {
    const safeName = basename(decodeURIComponent(name || '')).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName) {
        return res.status(400).json({ message: 'Invalid image filename' });
    }
    const fullPath = join(process.cwd(), 'uploads', safeName);
    if (!existsSync(fullPath)) {
        return res.status(404).json({ message: 'Image not found' });
    }
    return res.sendFile(safeName, { root: './uploads' });
}

export function createSecureUploadOptions(fieldName: string = 'photo', maxSizeBytes: number = 10 * 1024 * 1024) {
    return {
        fileFilter: (req: any, file: Express.Multer.File, cb: any) => {
            const isExtensionValid = Boolean(file.originalname && file.originalname.match(/^.*\.(jpg|jpeg|png|webp)$/i));
            const isMimeValid = ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype?.toLowerCase());

            if (isExtensionValid && isMimeValid) {
                cb(null, true);
            } else {
                cb(new MulterError('LIMIT_UNEXPECTED_FILE', fieldName), false);
            }
        },
        limits: { fileSize: maxSizeBytes },
        storage: require('multer').diskStorage({
            destination: './uploads',
            filename: (req: any, file: Express.Multer.File, cb: any) => {
                const ext = extname(file.originalname).toLowerCase() || '.jpg';
                const safeName = `${Date.now()}-${randomUUID()}${ext}`;
                cb(null, safeName);
            },
        }),
    };
}
