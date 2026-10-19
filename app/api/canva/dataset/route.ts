import { env } from 'cloudflare:workers';
import { authorize, sameOrigin } from '@/lib/server';
import { canvaAccessToken, canvaErrorResponse, authorizedCanvaProvider } from '@/lib/canva-runtime';

export async function GET(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    const requestedDesign = new URL(request.url).searchParams.get('designId');
    const designId = env.CANVA_DESIGN_ID || '';
    if (!designId)
      return Response.json({ error: 'Configure um design Canva de origem.' }, { status: 400 });
    if (requestedDesign && requestedDesign !== designId)
      return Response.json(
        { error: 'Este design não é o modelo Canva configurado para o Auto Encarte.' },
        { status: 403 },
      );
    const accessToken = await canvaAccessToken(user.email);
    const dataset = await authorizedCanvaProvider(user.email).getDesignDataset(
      accessToken,
      designId,
    );
    return Response.json({ dataset }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
