variable "vercel_team_id" {
  description = "Équipe Vercel (offre Pro, décision D6)."
  type        = string
}

variable "neon_org_id" {
  description = "Organisation Neon (facultatif pour un compte personnel)."
  type        = string
  default     = null
}

variable "neon_region" {
  description = "Région Neon, proche de la région des fonctions Vercel (fra1)."
  type        = string
  default     = "aws-eu-central-1"
}

variable "mail_redirect_to" {
  description = "Boîte de test qui reçoit tous les e-mails des aperçus."
  type        = string
}

variable "mail_from" {
  description = "Expéditeur des e-mails des aperçus (domaine vérifié chez Resend)."
  type        = string
}

variable "resend_api_key" {
  description = "Clé Resend des aperçus (envoi seulement)."
  type        = string
  sensitive   = true
}
