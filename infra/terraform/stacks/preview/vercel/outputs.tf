# Valeurs à reporter dans l'environnement GitHub « preview » (variables du workflow Aperçu).

output "vercel_project_id" {
  description = "Variable VERCEL_PROJECT_ID."
  value       = vercel_project.preview.id
}

output "neon_project_id" {
  description = "Variable NEON_PREVIEW_PROJECT_ID."
  value       = neon_project.preview.id
}

output "automation_bypass_secret" {
  description = "Secret VERCEL_AUTOMATION_BYPASS_SECRET : tofu output -raw automation_bypass_secret."
  value       = vercel_project.preview.protection_bypass_for_automation_secret
  sensitive   = true
}
