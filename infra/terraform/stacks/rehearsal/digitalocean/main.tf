# Répétition de bascule (temporaire) chez DigitalOcean : module de calcul du contrat commun (INFRA.md, section 6).

module "compute" {
  source = "../../../modules/compute-digitalocean"

  environment       = "rehearsal"
  location          = var.location
  ssh_public_key    = var.ssh_public_key
  ssh_allowed_cidrs = var.ssh_allowed_cidrs
  app_size          = var.app_size
  create_db_server  = true
  db_size           = var.db_size
  db_disk_gb        = var.db_disk_gb
  protect           = false
}
