# Couche commune : enregistrements DNS selon les adresses du fournisseur actif, compartiments R2.
#   tofu -chdir=infra/terraform/modules/edge test

mock_provider "cloudflare" {}

variables {
  environment = "rehearsal"
  account_id  = "0123456789abcdef0123456789abcdef"
  zone_id     = "fedcba9876543210fedcba9876543210"
  hostname    = "repetition.learnhub.example"
  ipv4        = "203.0.113.10"
  buckets     = ["media", "backups"]
}

run "ipv4_et_ipv6" {
  command = plan

  variables {
    ipv6 = "2001:db8::10"
  }

  assert {
    condition     = length(cloudflare_dns_record.app_aaaa) == 1 && cloudflare_dns_record.app_a.content == "203.0.113.10"
    error_message = "Avec une IPv6, un enregistrement A et un AAAA sont attendus."
  }

  assert {
    condition     = output.bucket_names["backups"] == "learnhub-rehearsal-backups"
    error_message = "Compartiments nommés learnhub-<environnement>-<usage>."
  }

  assert {
    condition     = output.r2_endpoint == "https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com"
    error_message = "Point d'accès S3 de juridiction UE attendu."
  }

  assert {
    condition     = length(cloudflare_r2_bucket_cors.media) == 0
    error_message = "Sans origine déclarée, aucune règle CORS."
  }
}

run "cors_des_medias" {
  command = plan

  variables {
    media_cors_origins = ["https://repetition.learnhub.example"]
  }

  assert {
    condition     = cloudflare_r2_bucket_cors.media[0].rules[0].allowed.origins[0] == "https://repetition.learnhub.example"
    error_message = "Envois directs autorisés depuis le site seulement."
  }

  assert {
    condition     = contains(cloudflare_r2_bucket_cors.media[0].rules[0].expose_headers, "ETag")
    error_message = "L'ETag doit être lisible par le front (dépôt en plusieurs parties)."
  }
}

run "ipv4_seule" {
  command = plan

  assert {
    condition     = length(cloudflare_dns_record.app_aaaa) == 0
    error_message = "Sans IPv6 (fournisseur sans IPv6 en v1), pas d'enregistrement AAAA."
  }
}
