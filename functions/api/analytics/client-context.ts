import { classifyRequestContext } from '../../../shared/shortenerLogic';
import { jsonResponse, type PagesContext } from '../../_lib/cfContext';

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const ctx = classifyRequestContext((name) => context.request.headers.get(name));
  return jsonResponse({
    countryCode: ctx.countryCode,
    country: ctx.country,
    region: ctx.region,
    city: ctx.city,
    timezone: ctx.timezone,
    device: ctx.device,
    os: ctx.os,
    browser: ctx.browser,
    referrerHost: ctx.referrerHost,
  });
};
