// API-Ergänzung: Bereich „HomeKit“ – nur die Senderlogos (holt der Kompass-Rechner, server/routes/home.ts).
export const logoUrl = (stationId: string) => `/api/home/logo/${encodeURIComponent(stationId)}`;
