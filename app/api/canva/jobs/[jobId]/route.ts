import { authorize, db, sameOrigin, ApiError } from '@/lib/server';
import {
  canvaAccessToken,
  canvaErrorResponse,
  canvaRuntimeEnabled,
  authorizedCanvaProvider,
} from '@/lib/canva-runtime';

export async function GET(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  try {
    const user = await authorize();
    sameOrigin(request);
    if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
    const { jobId } = await params;
    const ownedJob = await db()
      .prepare('SELECT id FROM canva_jobs WHERE id=? AND user_email=?')
      .bind(jobId, user.email.trim().toLowerCase())
      .first<{ id: string }>();
    if (!ownedJob) throw new ApiError(404, 'Trabalho Canva não encontrado.');
    const accessToken = await canvaAccessToken(user.email);
    const job = await authorizedCanvaProvider(user.email).getAutofillJob(accessToken, jobId);
    return Response.json({ job: job.job }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
