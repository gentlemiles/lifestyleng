import { NextResponse } from 'next/server';
import { requireAdmin } from '@/server/auth/guards';
import {
  MAX_MEDIA_BATCH_FILES,
  MAX_MEDIA_WEBP_BYTES,
  SAFE_WEBP_FILENAME_REGEX,
  commitMediaBatchToGithub,
  isValidUploadVertical,
  isValidWebpMagicBytes,
  resolveActiveUploadProvider,
  uploadMediaBatchToS3,
  type BatchMediaFileInput,
} from '@/server/services/github-media';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    await requireAdmin();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'ERR_UNAUTHORIZED';
    const status = code === 'ERR_FORBIDDEN' ? 403 : 401;
    return NextResponse.json(
      { error: 'Admin authentication required.' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Expected multipart/form-data upload payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawVertical = formData.get('vertical');
  const vertical = typeof rawVertical === 'string' ? rawVertical.trim() : '';
  if (!isValidUploadVertical(vertical)) {
    return NextResponse.json(
      {
        error:
          'Invalid media vertical. Allowed values: connectivity, products, stays, fleet, pages.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawFiles = formData.getAll('files');
  const rawClientIds = formData.getAll('clientIds');

  if (rawFiles.length === 0) {
    return NextResponse.json(
      { error: 'No photos were attached to the upload request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (rawFiles.length > MAX_MEDIA_BATCH_FILES) {
    return NextResponse.json(
      {
        error: `You can upload up to ${MAX_MEDIA_BATCH_FILES} photos at once per batch.`,
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validatedFiles: BatchMediaFileInput[] = [];
  const seenNames = new Set<string>();

  for (let i = 0; i < rawFiles.length; i += 1) {
    const entry = rawFiles[i];
    if (!(entry instanceof File)) {
      return NextResponse.json(
        { error: `Attachment #${i + 1} is not a valid file.` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const fileName = entry.name.trim().toLowerCase();
    if (!SAFE_WEBP_FILENAME_REGEX.test(fileName)) {
      return NextResponse.json(
        {
          error: `Invalid filename "${entry.name}". Only lowercase kebab-case .webp filenames are allowed.`,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (seenNames.has(fileName)) {
      return NextResponse.json(
        { error: `Duplicate filename "${fileName}" in upload batch.` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    seenNames.add(fileName);

    const bytes = new Uint8Array(await entry.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_WEBP_BYTES) {
      return NextResponse.json(
        {
          error: `"${fileName}" must be between 1 byte and 300 KB after optimization.`,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!isValidWebpMagicBytes(bytes)) {
      return NextResponse.json(
        {
          error: `"${fileName}" is not a valid WebP image (failed RIFF/WEBP header check).`,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const rawId = rawClientIds[i];
    const clientId =
      typeof rawId === 'string' && rawId.trim().length > 0
        ? rawId.trim().slice(0, 64)
        : `file-${i}`;

    validatedFiles.push({
      clientId,
      fileName,
      bytes,
    });
  }

  const provider = resolveActiveUploadProvider();
  if (provider === 'none') {
    return NextResponse.json(
      {
        error:
          'Direct photo uploads are not enabled yet in Hostinger environment variables (GITHUB_MEDIA_TOKEN is not configured). You can still choose photos via Browse Existing Library or paste an image link.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const result =
      provider === 's3'
        ? await uploadMediaBatchToS3({ vertical, files: validatedFiles })
        : await commitMediaBatchToGithub({ vertical, files: validatedFiles });

    return NextResponse.json(
      {
        uploaded: result.uploaded,
        commitSha: result.commitSha,
        provider: result.provider,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to upload photos right now. Please try again.';
    return NextResponse.json(
      { error: message },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
