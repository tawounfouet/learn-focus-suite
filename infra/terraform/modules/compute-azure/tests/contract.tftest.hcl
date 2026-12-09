# Test du contrat commun des modules de calcul (INFRA.md, section 6), sans identifiants :
# le fournisseur est simulé. Les mêmes assertions existent pour chaque module de calcul.
#   tofu -chdir=infra/terraform/modules/compute-azure test

# Le fournisseur valide le format des identifiants Azure qu'une ressource reçoit d'une autre :
# les valeurs simulées doivent donc être des identifiants bien formés.
mock_provider "azurerm" {
  mock_resource "azurerm_resource_group" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test" }
  }
  mock_resource "azurerm_virtual_network" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/virtualNetworks/vnet-test" }
  }
  mock_resource "azurerm_subnet" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/virtualNetworks/vnet-test/subnets/snet-test" }
  }
  mock_resource "azurerm_network_security_group" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/networkSecurityGroups/nsg-test" }
  }
  mock_resource "azurerm_public_ip" {
    defaults = {
      id         = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/publicIPAddresses/pip-test"
      ip_address = "203.0.113.20"
    }
  }
  mock_resource "azurerm_network_interface" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Network/networkInterfaces/nic-test" }
  }
  mock_resource "azurerm_linux_virtual_machine" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Compute/virtualMachines/vm-test" }
  }
  mock_resource "azurerm_managed_disk" {
    defaults = { id = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-test/providers/Microsoft.Compute/disks/disk-test" }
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
    condition     = output.provider_name == "azure"
    error_message = "provider_name doit valoir le nom du fournisseur."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.vars))) == "infra_env,lh_environment"
    error_message = "Seules les variables communes à l'environnement vont dans all.vars."
  }

  assert {
    condition     = join(",", sort(keys(output.inventory.all.children))) == "app,db,azure"
    error_message = "Groupes attendus : app, db et le groupe du fournisseur."
  }

  assert {
    condition = (
      join(",", sort(keys(output.inventory.all.children["azure"].vars))) ==
      "bootstrap_user,db_private_ip,infra_provider,subnet_cidr"
    )
    error_message = "Variables du groupe du fournisseur différentes du contrat."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children.app.children)) == "azure_app" &&
      join(",", keys(output.inventory.all.children.db.children)) == "azure_db"
    )
    error_message = "Les groupes app et db doivent contenir les groupes du fournisseur."
  }

  assert {
    condition = (
      join(",", keys(output.inventory.all.children["azure"].children["azure_app"].hosts)) == "rehearsal-azure-app" &&
      join(",", keys(output.inventory.all.children["azure"].children["azure_db"].hosts)) == "rehearsal-azure-db"
    )
    error_message = "Noms d'hôte attendus : <environnement>-<fournisseur>-<rôle>."
  }

  assert {
    condition = alltrue([
      for host in values(output.inventory.all.children["azure"].children["azure_db"].hosts) :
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

  # Propre à Azure.

  assert {
    condition     = output.app_public_ipv6 == null && output.bootstrap_user == "lhadmin"
    error_message = "Pas d'IPv6 en v1 ; premier passage avec l'administrateur créé par Terraform."
  }

  assert {
    condition     = azurerm_virtual_machine_data_disk_attachment.pgdata[0].lun == 0
    error_message = "Le disque de données doit être au LUN 0 (chemin db_data_device)."
  }

  assert {
    condition     = length(azurerm_management_lock.protect) == 0
    error_message = "Pas de verrou sans protect."
  }
}

run "sans_vm_postgresql" {
  command = apply

  variables {
    environment      = "staging"
    create_db_server = false
    protect          = true
  }

  assert {
    condition = (
      length(output.inventory.all.children["azure"].children["azure_db"].hosts) == 0 &&
      output.db_private_ip == null && output.db_data_device == null
    )
    error_message = "Sans VM PostgreSQL, le groupe db est vide et les sorties PostgreSQL sont nulles."
  }

  assert {
    condition     = output.inventory.all.vars.lh_environment == "staging"
    error_message = "lh_environment doit valoir l'environnement."
  }

  assert {
    condition     = length(azurerm_management_lock.protect) == 1
    error_message = "protect doit poser un verrou CanNotDelete sur le groupe de ressources."
  }
}

run "ssh_ipv4_uniquement" {
  command = plan

  variables {
    ssh_allowed_cidrs = ["203.0.113.10/32", "2001:db8::/32"]
  }

  assert {
    condition = alltrue([
      for rule in azurerm_network_security_group.vm["app"].security_rule :
      rule.source_address_prefix == "203.0.113.10/32" if rule.name == "allow-ssh"
    ])
    error_message = "Seules les adresses IPv4 doivent être reprises dans la règle SSH."
  }
}
