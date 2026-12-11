# Recette chez DigitalOcean : module de calcul du contrat commun (INFRA.md, section 6).
# La base de la recette est sur Neon (racine edge) : pas de VM PostgreSQL.
module "compute" {
  source = "../../../modules/compute-digitalocean"

  environment       = "staging"
  location          = var.location
  ssh_public_key    = var.ssh_public_key
  ssh_allowed_cidrs = var.ssh_allowed_cidrs
  app_size          = var.app_size
  create_db_server  = false
  protect           = false
}
