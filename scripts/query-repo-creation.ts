import { BigQuery } from "@google-cloud/bigquery";

const keyBase64 = process.env.GCP_SERVICE_ACCOUNT_KEY;
if (keyBase64 === undefined) throw new Error("No key");
const credentials = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
const bq = new BigQuery({ projectId: credentials.project_id, credentials });

async function main() {
  // Check what ref_types exist in CreateEvent for a recent vs old day
  for (const day of ["20260301", "20251001", "20250501"]) {
    const label = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
    const query = `
      SELECT
        JSON_VALUE(payload, '$.ref_type') AS ref_type,
        COUNT(*) AS cnt
      FROM \`githubarchive.day.${day}\`
      WHERE type = 'CreateEvent'
      GROUP BY ref_type
      ORDER BY cnt DESC
    `;
    try {
      const [rows] = await bq.query({ query });
      console.log(`\n${label} CreateEvent ref_types:`);
      for (const row of rows as any[]) {
        console.log(`  ${row.ref_type || "(null)"}: ${Number(row.cnt).toLocaleString()}`);
      }
    } catch (e: any) {
      console.log(`${label}: error - ${e.message?.slice(0, 150)}`);
    }
  }
}

main().catch(console.error);
