#!/usr/bin/env bash
# One-time setup, run in Google Cloud Shell (project bsa-classes):
#   bash scripts/setup-github-deploy.sh
# Creates a "github-deploy" service account that GitHub Actions uses to deploy the server,
# gives it only the roles a Firebase functions deploy needs, and saves its JSON key to ~/github-deploy-key.json
# (not printed). You copy that file into the GitHub secret FIREBASE_SERVICE_ACCOUNT_BSA_CLASSES, then delete it.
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
rm -f "$KEY"
gcloud iam service-accounts keys create "$KEY" --iam-account="$SA" >/dev/null 2>&1
echo
echo "Done. The deploy key is saved in Cloud Shell as ~/github-deploy-key.json (not printed here)."
echo "Next (do this yourself):"
echo "  1) cat ~/github-deploy-key.json      -> copy everything from { to }"
echo "  2) Paste it into GitHub secret FIREBASE_SERVICE_ACCOUNT_BSA_CLASSES"
echo "  3) rm ~/github-deploy-key.json       -> delete the copy from Cloud Shell"
