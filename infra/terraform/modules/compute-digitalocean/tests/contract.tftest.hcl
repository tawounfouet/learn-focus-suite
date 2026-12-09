# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-digitalocean test

# Identifiants simulés au format DigitalOcean (droplets à identifiant numérique).
mock_provider "digitalocean" {
  mock_resource "digitalocean_ssh_key" {
    defaults = { id = "41", fingerprint = "3b:16:bf:e4:8b:00:8b:b8:59:8c:a9:d3:f0:19:45:fa" }
  }
  mock_resource "digitalocean_vpc" {
    defaults = { id = "c7a4b3a0-0000-4000-8000-000000000001" }
  }
  mock_resource "digitalocean_droplet" {
    defaults = {
      id                   = "42"
      urn                  = "do:droplet:42"
      ipv4_address_private = "10.0.1.5"
      ipv6_address         = "2001:db8::42"
    }
  }
  mock_resource "digitalocean_reserved_ip" {
    defaults = { id = "203.0.113.50", ip_address = "203.0.113.50" }
  }
  mock_resource "digitalocean_volume" {
    defaults = { id = "c7a4b3a0-0000-4000-8000-000000000002", urn = "do:volume:c7a4b3a0-0000-4000-8000-000000000002" }
  }
}

variables {
  environment = "rehearsal"
  # Clé publique ed25519 aléatoire, sans clé privée : seul son format compte (vérifié par Azure).
  ssh_public_key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIJV2+aBiGs8PLsM+yhU47Gd96mFOEjT2jmCT6/k2xVl contract@test"
}

run "avec_vm_postgresql" {
  command = apply

  variables {
    create_db_server = true
  }

  assert {
    condition     = output.provider_name == "digitalocean"
    error_message = "provider_name doit valoir le nom du fournisseur."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.vars))) == "infra_env,lh_environment"
    error_message = "Seules les variables communes à l'environnement vont dans all.vars."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,db,digitalocean"
    error_message = "Groupes attendus : app, db et le groupe du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.children["digitalocean"].vars))) ==
      "bootstrap_user,db_private_ip,infra_provider,subnet_cidr"
    )
    error_message = "Variables du groupe du fournisseur différentes du contrat."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children.app.children)) == "digitalocean_app" &&
      join(",", keys(output.inventory.all.children.db.children)) == "digitalocean_db"
    )
    error_message = "Les groupes app et db doivent contenir les groupes du fournisseur."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children["digitalocean"].children["digitalocean_app"].hosts)) == "rehearsal-digitalocean-app" &&
      join(",", keys(output.inventory.all.children["digitalocean"].children["digitalocean_db"].hosts)) == "rehearsal-digitalocean-db"
    )
    error_message = "Noms d'hôte attendus : <environnement>-<fournisseur>-<rôle>."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children["digitalocean"].children["digitalocean_db"].hosts) :
      join(",", sort(keys(host))) == "ansible_host,pg_data_device,private_ip,vm_name" && startswith(host.pg_data_device, "/dev/disk/")
    ])
    error_message = "La VM PostgreSQL doit exposer ansible_host, private_ip, vm_name et un pg_data_device stable (/dev/disk/…)."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging" && output.inventory.all.vars.infra_env == "rehearsal"
    error_message = "rehearsal doit tourner avec LH_ENVIRONMENT=staging."
  }

  assert {
    condition     = output.db_private_ip != null && output.db_data_device != null && output.bootstrap_user != ""
    error_message = "Sorties PostgreSQL et bootstrap_user attendues."
  }

  # Propre à DigitalOcean.

  assert {
    condition     = output.db_data_device == "/dev/disk/by-id/scsi-0DO_Volume_learnhub-rehearsal-pgdata"
    error_message = "Chemin stable attendu : nom du volume."
  }

  assert {
    condition     = output.bootstrap_user == "root" && output.app_public_ipv6 == "2001:db8::42"
    error_message = "Premier passage en root ; IPv6 du droplet applicatif exposée."
  }

  assert {
    condition     = output.db_private_ip == "10.0.1.5"
    error_message = "Adresse privée attribuée par le VPC attendue."
  }
}

run "sans_vm_postgresql" {
  command = apply

  variables {
    environment      = "staging"
    create_db_server = false
  }

  assert {
    condition = (
      length(output.inventory.all.children["digitalocean"].children["digitalocean_db"].hosts) == 0 &&
      output.db_private_ip == null && output.db_data_device == null
    )
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }
}
