# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-aws test

# Identifiants simulés au format AWS ; sources de données simulées (AMI, zones, région).
mock_provider "aws" {
  mock_data "aws_region" {
    defaults = { region = "eu-west-3" }
  }
  mock_data "aws_availability_zones" {
    defaults = { names = ["eu-west-3a", "eu-west-3b", "eu-west-3c"] }
  }
  mock_data "aws_ami" {
    defaults = { id = "ami-0123456789abcdef0" }
  }
  mock_resource "aws_vpc" {
    defaults = { id = "vpc-0123456789abcdef0" }
  }
  mock_resource "aws_internet_gateway" {
    defaults = { id = "igw-0123456789abcdef0" }
  }
  mock_resource "aws_subnet" {
    defaults = { id = "subnet-0123456789abcdef0", availability_zone = "eu-west-3a" }
  }
  mock_resource "aws_route_table" {
    defaults = { id = "rtb-0123456789abcdef0" }
  }
  mock_resource "aws_security_group" {
    defaults = { id = "sg-0123456789abcdef0" }
  }
  mock_resource "aws_instance" {
    defaults = { id = "i-0123456789abcdef0" }
  }
  mock_resource "aws_eip" {
    defaults = { id = "eipalloc-0123456789abcdef0", public_ip = "203.0.113.30" }
  }
  mock_resource "aws_ebs_volume" {
    defaults = { id = "vol-0123456789abcdef0" }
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
    condition     = output.provider_name == "aws"
    error_message = "provider_name doit valoir le nom du fournisseur."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.vars))) == "infra_env,lh_environment"
    error_message = "Seules les variables communes à l'environnement vont dans all.vars."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,aws,db"
    error_message = "Groupes attendus : app, db et le groupe du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.children["aws"].vars))) ==
      "bootstrap_user,db_private_ip,infra_provider,subnet_cidr"
    )
    error_message = "Variables du groupe du fournisseur différentes du contrat."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children.app.children)) == "aws_app" &&
      join(",", keys(output.inventory.all.children.db.children)) == "aws_db"
    )
    error_message = "Les groupes app et db doivent contenir les groupes du fournisseur."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children["aws"].children["aws_app"].hosts)) == "rehearsal-aws-app" &&
      join(",", keys(output.inventory.all.children["aws"].children["aws_db"].hosts)) == "rehearsal-aws-db"
    )
    error_message = "Noms d'hôte attendus : <environnement>-<fournisseur>-<rôle>."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children["aws"].children["aws_db"].hosts) :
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

  # Propre à AWS.

  assert {
    condition     = output.db_data_device == "/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_vol0123456789abcdef0"
    error_message = "Chemin NVMe stable attendu (identifiant du volume EBS sans tiret)."
  }

  assert {
    condition     = output.bootstrap_user == "ubuntu" && output.app_public_ipv6 == null
    error_message = "Premier passage avec l'utilisateur des AMI Ubuntu ; pas d'IPv6 en v1."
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
      length(output.inventory.all.children["aws"].children["aws_db"].hosts) == 0 &&
      output.db_private_ip == null && output.db_data_device == null
    )
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }
}
