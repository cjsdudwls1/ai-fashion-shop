// POST: 상품 사진 업로드 → Supabase Storage(product-images 버킷) → 공개 URL 반환
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { UserError } from '@/services/orderService';

const BUCKET = 'product-images';
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
    return adminApi(async () => {
        const form = await req.formData();
        const file = form.get('file');
        if (!(file instanceof File)) throw new UserError('파일이 없습니다.');
        if (!file.type.startsWith('image/')) throw new UserError('이미지 파일만 올릴 수 있습니다.');
        if (file.size > MAX_BYTES) throw new UserError('사진 용량이 너무 큽니다 (5MB 이하).');

        const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
        const path = `products/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, file, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false,
        });
        if (error) throw new Error(`사진 업로드 실패: ${error.message}`);
        const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
        return NextResponse.json({ url: data.publicUrl });
    });
}
