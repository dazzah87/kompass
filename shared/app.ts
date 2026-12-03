// Produktname an EINER Stelle. Zum Umbenennen hier aendern (und Doku/Skripte per Suchen & Ersetzen).
import pkg from '../package.json' with { type: 'json' };

export const APP_NAME = 'Praekerly';
export const APP_SLUG = 'praekerly';
export const APP_VERSION: string = pkg.version;
export const REPO_URL = 'https://github.com/dazzah87/praekerly';
