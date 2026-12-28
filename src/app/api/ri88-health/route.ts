import { NextResponse } from 'next/server';
import { getRi88ControlState } from '@/lib/ri88-control';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await getRi88ControlState({ bypassCache: true });

  return NextResponse.json(
    {
      ok: true,
      platform: 'www',
      maintenance: Boolean(state.maintenance?.www?.enabled),
      updatedAt: state.updatedAt ?? null,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
