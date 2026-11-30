# Hosting smile-wrapper on S3 + CloudFront

`smile-wrapper` is a static single-page app. All processing (MediaPipe, analysis) runs in the browser, and results are sent from the browser to Google Apps Script endpoints. Hosting therefore needs only a private S3 bucket behind CloudFront. No Lambda or server is required.

```
Browser -> CloudFront (HTTPS, caching) -> S3 bucket (private, via Origin Access Control)
```

Deployment is handled by `.github/workflows/deploy-aws.yml`. The existing GitHub Pages workflow (`deploy.yml`) is unchanged.

## Why this and not Lambda

- Lambda responses are capped at 6 MB. `face_landmarker.task` is in the repo twice and is close to that size.
- S3 + CloudFront gives caching, compression and HTTPS at lower cost, with no code to run.
- The app uses `createMemoryHistory`, so URLs never change. No SPA rewrite rules are needed. A refresh returns the user to the login screen (same as on GitHub Pages).
- Session data (participant, session id, intake) lives only in browser memory. Nothing on the server stores it.

## One-time AWS setup

Replace `<...>` placeholders. Region for the bucket can be any; the ACM certificate for a custom domain must be in `us-east-1`.

### 1. Create the S3 bucket

```bash
aws s3api create-bucket --bucket <BUCKET> --region <REGION> \
  --create-bucket-configuration LocationConstraint=<REGION>
aws s3api put-public-access-block --bucket <BUCKET> \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

(Omit `--create-bucket-configuration` if the region is `us-east-1`.) Keep the bucket private and do not enable static website hosting.

### 2. Create the CloudFront distribution

In the console (CloudFront > Create distribution):

- **Origin**: the S3 bucket (REST endpoint, not the website endpoint).
- **Origin access**: Origin access control (OAC). Create a new OAC with signing enabled. Choose "Copy policy" and apply it to the bucket in step 3.
- **Viewer protocol policy**: Redirect HTTP to HTTPS. This is required because camera access (`getUserMedia`) only works on HTTPS.
- **Cache policy**: `CachingOptimized`.
- **Compress objects automatically**: Yes.
- **Default root object**: `index.html`.
- **Custom domain (optional)**: add an alternate domain name and an ACM certificate from `us-east-1`.

Optional: add custom error responses for 403 and 404 returning `/index.html` with status 200. The app doesn't need them today, but they prevent errors if you later switch to history-mode routing.

### 3. Bucket policy for CloudFront

Allows only your distribution to read the bucket.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowCloudFrontRead",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::<BUCKET>/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/<DISTRIBUTION_ID>"
        }
      }
    }
  ]
}
```

### 4. GitHub OIDC role (no long-lived keys)

Create the identity provider once per account:

- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

Create an IAM role with this trust policy (replace `<ORG>/<REPO>`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:<ORG>/<REPO>:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

Attach this permissions policy (least privilege):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::<BUCKET>"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::<BUCKET>/*"
    },
    {
      "Effect": "Allow",
      "Action": ["cloudfront:CreateInvalidation"],
      "Resource": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/<DISTRIBUTION_ID>"
    }
  ]
}
```

### 5. GitHub repository configuration

Settings > Secrets and variables > Actions:

| Type     | Name                         | Value                                |
| -------- | ---------------------------- | ------------------------------------ |
| Secret   | `AWS_ROLE_ARN`               | ARN of the role from step 4          |
| Variable | `AWS_REGION`                 | Bucket region, e.g. `ap-southeast-2` |
| Variable | `S3_BUCKET`                  | Bucket name                          |
| Variable | `CLOUDFRONT_DISTRIBUTION_ID` | Distribution ID, e.g. `E123ABC...`   |

## What the workflow does

1. Checks out, installs with `npm ci`, and runs `npm run build` with `BASE_PATH=/`.
   `vite.config.js` uses `/smile-wrapper/` by default (GitHub Pages) and `BASE_PATH` overrides it. CloudFront serves from the root, so the default would 404 every asset.
2. Assumes the AWS role through OIDC.
3. Syncs `dist/` to S3 (excluding `index.html`) with a one-year immutable cache header, and deletes files that no longer exist.
4. Uploads `index.html` with `no-cache` so users always get the latest hashed asset names.
5. Re-uploads `.wasm` and `.task` files with explicit content types.
6. Invalidates `/index.html` and `/` on CloudFront.

It runs on every push to `main` and can be started manually (`workflow_dispatch`).

## Verifying a deployment

1. Open the CloudFront URL (`https://<id>.cloudfront.net/`). The login screen should load.
2. In browser dev tools, check the Network tab. No asset should return 403 or 404, and assets should come from the root path (not `/smile-wrapper/`).
3. Confirm the camera prompt appears on a module page. The `face_landmarker.task` file should load from `/models/` (check the Network tab).
4. Check `x-cache: Hit from cloudfront` on a second load of a hashed asset.

## Troubleshooting

| Symptom                        | Likely cause                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| Blank page, assets 404         | Build ran without `BASE_PATH=/`, so assets point at `/smile-wrapper/`.              |
| Everything returns 403         | Bucket policy missing or has the wrong distribution ARN. OAC not attached.          |
| Old version still showing      | Invalidation failed or browser cached `index.html`. Check the workflow's last step. |
| `AccessDenied` in the workflow | Trust policy `sub` doesn't match the repo or branch. Check the role's trust policy. |
| Camera prompt never appears    | Page not served over HTTPS.                                                         |
| WASM or model fails to load    | Wrong content type. Re-run the workflow, or check object metadata in S3.            |

## Things to be aware of

- `localStorage` data (Pronator assessment history) is per origin. Users moving from GitHub Pages to the CloudFront domain start with empty data.
- Both Google Apps Script URLs are hardcoded in the source. Name, date of birth and sex are sent to them. That is unchanged by this deployment, but worth reviewing for privacy.
- Third-party runtime dependencies (`cdn.jsdelivr.net`, `storage.googleapis.com`) must be reachable by users. If you add a Content-Security-Policy response headers policy to CloudFront, allow these hosts plus `script.google.com`.
