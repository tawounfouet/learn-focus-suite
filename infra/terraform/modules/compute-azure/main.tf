# Module de calcul Azure, conforme au contrat commun (INFRA.md, section 6) : groupe de
# ressources, réseau virtuel, groupes de sécurité réseau, VM applicative et, en option,
# VM PostgreSQL avec un disque de données managé (LUN 0). Pas de service managé (ADR 0003).

locals {
  # Tailles abstraites du contrat (série B v2 : disques SCSI, pas de disque temporaire).
  sizes = {
    small  = "Standard_B2als_v2" # 2 vCPU, 4 Go
    medium = "Standard_B4als_v2" # 4 vCPU, 8 Go
  }

  tags = {
    project     = "learnhub"
    environment = var.environment
    managed-by  = "terraform"
  }

  # Adresses fixes dans le sous-réseau privé (Azure réserve les 4 premières).
  app_private_ip = cidrhost(var.subnet_cidr, 10)
  db_private_ip  = cidrhost(var.subnet_cidr, 20)

  # Pas d'IPv6 chez Azure en v1 : seules les adresses IPv4 autorisées en SSH sont reprises.
  ssh_cidrs_v4 = [for cidr in var.ssh_allowed_cidrs : cidr if !strcontains(cidr, ":")]

  vms = merge(
    {
      app = {
        size       = local.sizes[var.app_size]
        private_ip = local.app_private_ip
      }
    },
    var.create_db_server ? {
      db = {
        size       = local.sizes[var.db_size]
        private_ip = local.db_private_ip
      }
    } : {},
  )

  # Règles entrantes par rôle ; le trafic du réseau virtuel (API vers PostgreSQL) est
  # autorisé par la règle par défaut AllowVnetInBound.
  public_rules = {
    app = [
      { name = "ssh", priority = 100, protocol = "Tcp", port = "22", sources = local.ssh_cidrs_v4 },
      { name = "http", priority = 110, protocol = "Tcp", port = "80", sources = ["Internet"] },
      { name = "https", priority = 120, protocol = "Tcp", port = "443", sources = ["Internet"] },
      { name = "http3", priority = 130, protocol = "Udp", port = "443", sources = ["Internet"] },
    ]
    db = [
      { name = "ssh", priority = 100, protocol = "Tcp", port = "22", sources = local.ssh_cidrs_v4 },
    ]
  }
}

resource "azurerm_resource_group" "main" {
  name     = "rg-learnhub-${var.environment}"
  location = var.location
  tags     = local.tags
}

# Protection contre la suppression : verrou sur tout le groupe de ressources.
resource "azurerm_management_lock" "protect" {
  count      = var.protect ? 1 : 0
  name       = "learnhub-${var.environment}-protect"
  scope      = azurerm_resource_group.main.id
  lock_level = "CanNotDelete"
  notes      = "Géré par Terraform : retirer protect pour supprimer l'environnement."
}

resource "azurerm_virtual_network" "main" {
  name                = "vnet-learnhub-${var.environment}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  address_space       = [var.network_cidr]
  tags                = local.tags
}

resource "azurerm_subnet" "main" {
  name                 = "snet-learnhub"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.subnet_cidr]
}

resource "azurerm_network_security_group" "vm" {
  for_each            = local.vms
  name                = "nsg-learnhub-${var.environment}-${each.key}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags

  # Une seule source (adresse ou étiquette de service comme « Internet ») : champ au
  # singulier ; plusieurs adresses : champ au pluriel. Règle omise sans aucune source.
  dynamic "security_rule" {
    for_each = [for rule in local.public_rules[each.key] : rule if length(rule.sources) > 0]
    content {
      name                       = "allow-${security_rule.value.name}"
      priority                   = security_rule.value.priority
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = security_rule.value.protocol
      source_port_range          = "*"
      destination_port_range     = security_rule.value.port
      source_address_prefix      = length(security_rule.value.sources) == 1 ? security_rule.value.sources[0] : null
      source_address_prefixes    = length(security_rule.value.sources) > 1 ? security_rule.value.sources : null
      destination_address_prefix = "*"
    }
  }
}

resource "azurerm_public_ip" "vm" {
  for_each            = local.vms
  name                = "pip-learnhub-${var.environment}-${each.key}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  allocation_method   = "Static"
  sku                 = "Standard"
  tags                = local.tags
}

resource "azurerm_network_interface" "vm" {
  for_each            = local.vms
  name                = "nic-learnhub-${var.environment}-${each.key}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags

  ip_configuration {
    name                          = "primary"
    subnet_id                     = azurerm_subnet.main.id
    private_ip_address_allocation = "Static"
    private_ip_address            = each.value.private_ip
    public_ip_address_id          = azurerm_public_ip.vm[each.key].id
  }
}

resource "azurerm_network_interface_security_group_association" "vm" {
  for_each                  = local.vms
  network_interface_id      = azurerm_network_interface.vm[each.key].id
  network_security_group_id = azurerm_network_security_group.vm[each.key].id
}

resource "azurerm_linux_virtual_machine" "vm" {
  for_each              = local.vms
  name                  = "learnhub-${var.environment}-${each.key}"
  computer_name         = "learnhub-${var.environment}-${each.key}"
  resource_group_name   = azurerm_resource_group.main.name
  location              = azurerm_resource_group.main.location
  size                  = each.value.size
  admin_username        = var.admin_username
  network_interface_ids = [azurerm_network_interface.vm[each.key].id]
  tags                  = merge(local.tags, { role = each.key })

  disable_password_authentication = true

  admin_ssh_key {
    username   = var.admin_username
    public_key = var.ssh_public_key
  }

  os_disk {
    name                 = "osdisk-learnhub-${var.environment}-${each.key}"
    caching              = "ReadWrite"
    storage_account_type = "StandardSSD_LRS"
    disk_size_gb         = 30
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }

  # Ansible se charge de toute la configuration ; une nouvelle image ou une autre clé ne
  # doivent pas recréer la VM par accident.
  lifecycle {
    ignore_changes = [source_image_reference, admin_ssh_key]
  }
}

# Disque des données PostgreSQL : il survit à la reconstruction de la VM. Livré vide ;
# Ansible le formate (ext4) et le monte sur /var/lib/postgresql (pg_data_device).
resource "azurerm_managed_disk" "pgdata" {
  count                = var.create_db_server ? 1 : 0
  name                 = "disk-learnhub-${var.environment}-pgdata"
  resource_group_name  = azurerm_resource_group.main.name
  location             = azurerm_resource_group.main.location
  storage_account_type = "StandardSSD_LRS"
  create_option        = "Empty"
  disk_size_gb         = var.db_disk_gb
  tags                 = merge(local.tags, { role = "db" })
}

resource "azurerm_virtual_machine_data_disk_attachment" "pgdata" {
  count              = var.create_db_server ? 1 : 0
  managed_disk_id    = azurerm_managed_disk.pgdata[0].id
  virtual_machine_id = azurerm_linux_virtual_machine.vm["db"].id
  lun                = 0
  caching            = "None"
}
