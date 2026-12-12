# Couche commune Cloudflare d'un environnement (ADR 0003) : enregistrements DNS vers le
# fournisseur de calcul actif et compartiments R2 (juridiction UE : données stockées dans l'UE).

locals {
  buckets = { for b in var.buckets : b => "learnhub-${var.environment}-${b}" }
}

resource "cloudflare_dns_record" "app_a" {
  zone_id = var.zone_id
  name    = var.hostname
  type    = "A"
  content = var.ipv4
  ttl     = var.ttl
  proxied = var.proxied
  comment = "LearnHub ${var.environment} (géré par Terraform)"
}

resource "cloudflare_dns_record" "app_aaaa" {
  count   = var.ipv6 == null ? 0 : 1
  zone_id = var.zone_id
  name    = var.hostname
  type    = "AAAA"
  content = var.ipv6
  ttl     = var.ttl
  proxied = var.proxied
  comment = "LearnHub ${var.environment} (géré par Terraform)"
}

resource "cloudflare_r2_bucket" "this" {
  for_each     = local.buckets
  account_id   = var.account_id
  name         = each.value
  jurisdiction = "eu"
  location     = "weur"
}

# Envois directs du navigateur vers le compartiment des médias (URL pré-signées) : PUT et GET depuis
# le site seulement ; l'ETag de chaque part est lu par le front (dépôt en plusieurs parties).
resource "cloudflare_r2_bucket_cors" "media" {
  count        = contains(var.buckets, "media") && length(var.media_cors_origins) > 0 ? 1 : 0
  account_id   = var.account_id
  bucket_name  = cloudflare_r2_bucket.this["media"].name
  jurisdiction = "eu"
  rules = [{
    id = "learnhub-direct-uploads"
    allowed = {
      methods = ["GET", "PUT", "HEAD"]
      origins = var.media_cors_origins
      headers = ["Content-Type"]
    }
    expose_headers  = ["ETag"]
    max_age_seconds = 3600
  }]
}
