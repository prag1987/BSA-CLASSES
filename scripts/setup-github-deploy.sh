#!/usr/bin/env bash
# One-time setup, run in Google Cloud Shell (project bsa-classes):
#   bash scripts/setup-github-deploy.sh
# Creates a "github-deploy" service account that GitHub Actions uses to deploy the server,
# gives it only the roles a Firebase functions deploy needs, and prints its JSON key once.
# Copy the printed JSON into the GitHub secret FIREBASE_SERVICE_ACCOUNT_BSA_CLASSES, then the key file is deleted.
set -euo pipefail
PROJECT=bsa-classes
NAME=github-deploy
SA="$NAME@$PROJECT.iam.gserviceaccount.com"

gcloud config set project "$PROJECT" >/dev/null
if ! gcloud iam service-accounts describe "$SA" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$NAME" --display-name="GitHub deploy (BSA Home Tutor)"
fi

for ROLE in \
  roles/firebase.admin \
  roles/cloudfunctions.admin \
  roles/run.admin \
  roles/iam.serviceAccountUser \
  roles/secretmanager.admin \
  roles/cloudscheduler.admin \
  roles/artifactregistry.admin \
  roles/cloudbuild.builds.editor \
  roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role="$ROLE" --condition=None -q >/dev/null
  echo "granted $ROLE"
done

KEY="$HOME/github-deploy-key.json"
gcloud iam service-accounts keys create "$KEY" --iam-account="$SA"
echo
echo "===== Copy everything between the lines into GitHub secret FIREBASE_SERVICE_ACCOUNT_BSA_CLASSES ====="
cat "$KEY"
echo
echo "====================================================================================================="
rm -f "$KEY"
echo "Key file deleted from Cloud Shell. Keep it only in GitHub Secrets."
