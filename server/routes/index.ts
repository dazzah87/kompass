// Alle API-Routen an einem Ort – und ihr Typ als Vertrag für die App (src/api.ts liest daraus Eingaben und Antworten).
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { adminRoutes } from './admin.ts';
import { authRoutes } from './auth.ts';
import { calendarRoutes } from './calendars.ts';
import { contactRoutes } from './contacts.ts';
import { cookidooRoutes } from '../addons/cookidoo/routes/cookidoo.ts';
import { diagRoutes } from './diag.ts';
import { eventRoutes } from './events.ts';
import { familyRoutes } from './family.ts';
import { geoRoutes } from './geo.ts';
import { albumRoutes } from './album.ts';
import { homeRoutes } from '../addons/music/routes/home.ts';
import { photoRoutes } from './photos.ts';
import { plexRoutes } from '../addons/music/routes/plex.ts';
import { pinRoutes } from './pin.ts';
import { problemRoutes } from './problems.ts';
import { pushRoutes } from './push.ts';
import { rewardRoutes } from './rewards.ts';
import { rideRoutes } from './rides.ts';
import { templateRoutes } from './templates.ts';
import { searchRoutes } from './search.ts';
import { starRoutes } from './stars.ts';
import { streamRoutes } from './stream.ts';
import { syncRoutes } from './sync.ts';
import { syncEventRoutes } from './syncEvents.ts';
import { timetableRoutes } from './timetables.ts';
import { todoRoutes } from './todos.ts';
import { ttsRoutes } from '../addons/tts/routes/tts.ts';

export const apiRoutes = new Hono<Env>()
  .route('/', authRoutes)
  .route('/', diagRoutes)
  .route('/', adminRoutes)
  .route('/', familyRoutes)
  .route('/', photoRoutes)
  .route('/', albumRoutes)
  .route('/', pushRoutes)
  .route('/', calendarRoutes)
  .route('/', eventRoutes)
  .route('/', syncRoutes)
  .route('/', syncEventRoutes)
  .route('/', rideRoutes)
  .route('/', templateRoutes)
  .route('/', timetableRoutes)
  .route('/', todoRoutes)
  .route('/', starRoutes)
  .route('/', rewardRoutes)
  .route('/', contactRoutes)
  .route('/', pinRoutes)
  .route('/', problemRoutes)
  .route('/', searchRoutes)
  .route('/', geoRoutes)
  .route('/', ttsRoutes)
  .route('/', homeRoutes)
  .route('/', plexRoutes)
  .route('/', cookidooRoutes)
  .route('/', streamRoutes);

/** Vertrag App ↔ Server: nur als Typ in src/api.ts benutzt */
export type ApiType = typeof apiRoutes;
