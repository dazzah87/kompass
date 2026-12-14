// Produktname an EINER Stelle. Zum Umbenennen hier aendern (und Doku/Skripte per Suchen & Ersetzen).
import pkg from '../package.json' with { type: 'json' };

export const APP_NAME = 'Kompass';
export const APP_SLUG = 'kompass';
export const APP_VERSION: string = pkg.version;
export const REPO_URL = 'https://github.com/dazzah87/kompass';

/** Header, mit dem die App bei jeder Anfrage ihren Stand meldet („0.3.0+7a15a02“) – für „Version je Gerät“ */
export const APP_HEADER = 'x-kompass-app';
/** Header: „app“ = vom Home-Bildschirm geöffnet, „browser“ = im Browser – für „Version je Gerät“ */
export const MODE_HEADER = 'x-kompass-mode';
/** Gültiger App-Stand: Version, optional „+“ und kurze Commit-Nummer */
export const APP_TAG = /^\d{1,4}\.\d{1,4}\.\d{1,4}(\+[0-9a-f]{7,40})?$/;
