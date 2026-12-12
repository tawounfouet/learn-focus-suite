variable "environment" {
  description = "Nom de l'environnement (staging, production)."
  type        = string
}

variable "account_id" {
  description = "Identifiant du compte Cloudflare (R2)."
  type        = string
}

variable "zone_id" {
  description = "Identifiant de la zone DNS du domaine."
  type        = string
}

variable "hostname" {
  description = "Nom complet du site (ex. recette.learnhub.fr)."
  type        = string
}

variable "ipv4" {
  description = "Adresse IPv4 de la VM applicative du fournisseur actif."
  type        = string
}

variable "ipv6" {
  description = "Adresse IPv6 de la VM applicative du fournisseur actif (nulle : pas d'enregistrement AAAA)."
  type        = string
  default     = null
}

variable "ttl" {
  description = "Durée de vie des enregistrements DNS, en secondes (1 : automatique). Baisser à 60 la veille d'une bascule."
  type        = number
  default     = 1
}

variable "proxied" {
  description = <<-EOT
    Passer le trafic par le proxy Cloudflare. Désactivé par défaut : Caddy
    obtient lui-même ses certificats. Si activé, régler le chiffrement SSL de
    la zone sur « Full (strict) ».
  EOT
  type        = bool
  default     = false
}

variable "buckets" {
  description = "Compartiments R2 à créer, préfixés par learnhub-<environnement>-."
  type        = list(string)
  default     = ["media"]
}

variable "media_cors_origins" {
  description = "Origines autorisées à envoyer des fichiers dans le compartiment media (CORS). Vide : pas de règle."
  type        = list(string)
  default     = []
}
