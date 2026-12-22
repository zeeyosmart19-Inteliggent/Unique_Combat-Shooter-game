# Terraform skeleton for one region on a generic Kubernetes provider. STATUS: not validated (no terraform on the authoring machine); fill the provider block for your cloud.
terraform {
  required_version = ">= 1.8"
  required_providers { kubernetes = { source = "hashicorp/kubernetes", version = "~> 2.31" }, helm = { source = "hashicorp/helm", version = "~> 2.14" } }
}
variable "region_name" { type = string, default = "eu" }
variable "max_gameservers" { type = number, default = 200, description = "Cost ceiling for this region" }
variable "agones_version" { type = string, default = "1.45.0" }

resource "kubernetes_namespace" "uc" { metadata { name = "uc" } }
resource "helm_release" "agones" {
  name = "agones"  repository = "https://agones.dev/chart/stable"  chart = "agones"  version = var.agones_version
  namespace = "agones-system"  create_namespace = true
  set { name = "agones.featureGates" value = "PlayerTracking=true" }
}
# Secrets are created outside Terraform state by your secret manager (see Docs/phase09_15/ops.md); this only references them.
data "kubernetes_secret" "uc" { metadata { name = "uc-secrets"  namespace = kubernetes_namespace.uc.metadata[0].name } }
output "max_gameservers" { value = var.max_gameservers }
