import { BigQuery } from "@google-cloud/bigquery";

let instance: BigQuery | null = null;

export function getBigQueryClient(): BigQuery {
  if (instance) return instance;

  const keyBase64 = process.env.GCP_SERVICE_ACCOUNT_KEY;
  if (!keyBase64) {
    throw new Error("GCP_SERVICE_ACCOUNT_KEY environment variable is not set");
  }

  const credentials = JSON.parse(
    Buffer.from(keyBase64, "base64").toString("utf-8"),
  );

  instance = new BigQuery({
    projectId: credentials.project_id,
    credentials,
  });

  return instance;
}
