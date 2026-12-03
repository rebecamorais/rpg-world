import { NextResponse } from 'next/server';

import { getApi } from '@api';

import { reportUnexpected } from '@shared/http/error-response';

export async function GET(req: Request) {
  try {
    const { authApi } = await getApi();
    const user = await authApi.getSessionUser();

    if (!user) {
      return NextResponse.json(null, { status: 401 });
    }

    return NextResponse.json(user, { status: 200 });
  } catch (error) {
    // No session answers null, never throws: anything thrown here is unexpected
    reportUnexpected(error, { req });
    return NextResponse.json(null, { status: 500 });
  }
}
