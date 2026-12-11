variable "environment" {
  description = "Nom de l'environnement (staging, production)."
  type        = string
}

variable "location" {
  description = "Centre de données Hetzner (fsn1, nbg1, hel1)."
  type        = string
  default     = "fsn1"
}

variable "network_zone" {
  description = "Zone réseau Hetzner correspondant à la localisation."
  type        = string
  default     = "eu-central"
}

variable "network_cidr" {
  description = "Plage du réseau privé."
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_cidr" {
  description = "Sous-réseau privé des serveurs."
  type        = string
  default     = "10.0.1.0/24"
}

variable "image" {
  description = "Image système des serveurs."
  type        = string
  default     = "ubuntu-24.04"
}

variable "ssh_public_key" {
  description = "Clé publique SSH utilisée par Ansible et la CI."
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "Adresses autorisées en SSH. Restreindre dès que possible (bastion, IP fixe)."
  type        = list(string)
  default     = ["0.0.0.0/0", "::/0"]
}

variable "app_server_type" {
  description = "Type du VPS applicatif (Caddy, API, worker)."
  type        = string
  default     = "cx23"
}

variable "create_db_server" {
  description = "Créer un VPS PostgreSQL dédié (production). En recette, la base est sur Neon."
  type        = bool
  default     = false
}

variable "db_server_type" {
  description = "Type du VPS PostgreSQL."
  type        = string
  default     = "cx33"
}

variable "db_volume_size" {
  description = "Taille du volume des données PostgreSQL, en Go."
  type        = number
  default     = 40
}

variable "server_backups" {
  description = "Activer les sauvegardes Hetzner des serveurs (+20 % du prix du serveur)."
  type        = bool
  default     = false
}

variable "protect" {
  description = "Protéger serveurs et volume contre la suppression et la reconstruction."
  type        = bool
  default     = false
}
