import { Bell, Lock, User, Globe, CreditCard, Shield, Moon } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const settingsSections = [
  {
    id: 'account',
    icon: User,
    title: 'Compte',
    description: 'Gérez vos informations de compte',
  },
  {
    id: 'notifications',
    icon: Bell,
    title: 'Notifications',
    description: 'Configurez vos préférences de notification',
  },
  {
    id: 'security',
    icon: Lock,
    title: 'Sécurité',
    description: 'Mot de passe et authentification',
  },
  {
    id: 'privacy',
    icon: Shield,
    title: 'Confidentialité',
    description: 'Contrôlez la visibilité de votre profil',
  },
  {
    id: 'billing',
    icon: CreditCard,
    title: 'Facturation',
    description: 'Gérez vos abonnements et paiements',
  },
  {
    id: 'language',
    icon: Globe,
    title: 'Langue & Région',
    description: 'Choisissez votre langue préférée',
  },
];

export default function Settings() {
  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Paramètres</h1>
          <p className="text-muted-foreground mt-1">
            Gérez vos préférences et paramètres de compte.
          </p>
        </div>

        {/* Settings Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {settingsSections.map((section) => (
            <button
              key={section.id}
              className="card-flat p-5 text-left hover:border-primary/50 transition-colors group"
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center flex-shrink-0 group-hover:bg-primary/10 transition-colors">
                  <section.icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-medium text-foreground group-hover:text-primary transition-colors">
                    {section.title}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {section.description}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Notifications Settings */}
        <div className="card-flat p-6">
          <h2 className="font-semibold text-foreground mb-4">
            Préférences de notification
          </h2>
          <div className="space-y-4">
            {[
              {
                title: 'Mises à jour des cours',
                description: 'Recevoir des notifications pour les nouveaux contenus',
                enabled: true,
              },
              {
                title: 'Rappels d\'apprentissage',
                description: 'Rappels quotidiens pour maintenir votre série',
                enabled: true,
              },
              {
                title: 'Promotions et offres',
                description: 'Recevoir des offres spéciales et réductions',
                enabled: false,
              },
              {
                title: 'Newsletter',
                description: 'Actualités et articles de la plateforme',
                enabled: true,
              },
            ].map((pref, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-4 rounded-lg bg-secondary/30"
              >
                <div>
                  <p className="font-medium text-foreground">{pref.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {pref.description}
                  </p>
                </div>
                <button
                  className={cn(
                    'relative w-11 h-6 rounded-full transition-colors',
                    pref.enabled ? 'bg-primary' : 'bg-border'
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-1 w-4 h-4 rounded-full bg-white transition-transform',
                      pref.enabled ? 'left-6' : 'left-1'
                    )}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Appearance */}
        <div className="card-flat p-6">
          <h2 className="font-semibold text-foreground mb-4">Apparence</h2>
          <div className="flex items-center justify-between p-4 rounded-lg bg-secondary/30">
            <div className="flex items-center gap-3">
              <Moon className="w-5 h-5 text-muted-foreground" />
              <div>
                <p className="font-medium text-foreground">Mode sombre</p>
                <p className="text-sm text-muted-foreground">
                  Basculer entre les thèmes clair et sombre
                </p>
              </div>
            </div>
            <button className="relative w-11 h-6 rounded-full bg-border transition-colors">
              <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform" />
            </button>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="card-flat p-6 border-destructive/20">
          <h2 className="font-semibold text-destructive mb-2">Zone de danger</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Ces actions sont irréversibles. Procédez avec prudence.
          </p>
          <div className="flex gap-3">
            <Button variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10">
              Désactiver le compte
            </Button>
            <Button variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10">
              Supprimer le compte
            </Button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
