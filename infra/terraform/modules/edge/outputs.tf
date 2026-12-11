output "bucket_names" {
  description = "Noms des compartiments R2, par usage (media, backups…)."
  value       = { for k, b in cloudflare_r2_bucket.this : k => b.name }
}

output "r2_endpoint" {
  description = "Point d'accès S3 des compartiments R2 de juridiction UE."
  value       = "https://${var.account_id}.eu.r2.cloudflarestorage.com"
}

output "hostname" {
  description = "Nom complet du site."
  value       = var.hostname
}
