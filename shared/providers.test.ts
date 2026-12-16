import { describe, expect, it } from 'vitest';
import { feedUrlProblem, providerFromEmail, providerFromUrl } from './providers';

describe('providerFromEmail', () => {
  it.each([
    ['nutzer@gmail.com', 'google'],
    ['Nutzer@GoogleMail.com', 'google'],
    ['nutzer@hotmail.de', 'outlook'],
    ['nutzer@outlook.com', 'outlook'],
    ['nutzer@live.de', 'outlook'],
    ['nutzer@msn.com', 'outlook'],
    ['nutzer@icloud.com', 'icloud'],
    ['nutzer@me.com', 'icloud'],
    ['nutzer@mac.com', 'icloud'],
    ['nutzer@gmx.de', 'ics'],
    ['nutzer@web.de', 'ics'],
    ['nutzer@yahoo.com', 'ics'],
    ['kaputt', 'ics'],
  ])('%s -> %s', (email, provider) => expect(providerFromEmail(email)).toBe(provider));
});

describe('providerFromUrl', () => {
  it.each([
    ['https://calendar.google.com/calendar/ical/x%40gmail.com/private-abc/basic.ics', 'google'],
    ['https://outlook.live.com/owa/calendar/abc/def/calendar.ics', 'outlook'],
    ['https://outlook.office365.com/owa/calendar/abc/def/calendar.ics', 'outlook'],
    ['webcal://p42-caldav.icloud.com/published/2/abc', 'icloud'],
    ['https://example.org/ferien.ics', null],
    ['kein link', null],
  ])('%s -> %s', (url, provider) => expect(providerFromUrl(url)).toBe(provider));
});

describe('feedUrlProblem', () => {
  it('erkennt typische Verwechslungen', () => {
    expect(feedUrlProblem('nutzer@gmail.com')).toMatch(/E-Mail-Adresse/);
    expect(feedUrlProblem('http://example.org/a.ics')).toMatch(/https/);
    expect(feedUrlProblem('https://calendar.google.com/calendar/embed?src=x')).toMatch(/Geheime Adresse/);
    expect(feedUrlProblem('https://outlook.live.com/owa/calendar/a/b/calendar.html')).toMatch(/ICS-Link/);
  });
  it('akzeptiert gültige Links', () => {
    expect(feedUrlProblem('')).toBeNull();
    expect(feedUrlProblem('webcal://p42-caldav.icloud.com/published/2/abc')).toBeNull();
    expect(feedUrlProblem('https://outlook.live.com/owa/calendar/a/b/calendar.ics')).toBeNull();
  });
});
