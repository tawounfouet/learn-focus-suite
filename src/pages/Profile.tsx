import { Camera, Mail, MapPin, Calendar, Save } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { currentUser, learnerStats, certificates } from '@/mock/data';

export default function Profile() {
  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Mon profil</h1>
          <p className="text-muted-foreground mt-1">
            Gérez vos informations personnelles.
          </p>
        </div>

        {/* Profile Card */}
        <div className="card-flat p-6">
          <div className="flex flex-col md:flex-row gap-6">
            {/* Avatar */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-32 h-32 rounded-full object-cover ring-4 ring-border"
                />
                <button className="absolute bottom-0 right-0 p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <Button variant="outline" size="sm">
                Changer la photo
              </Button>
            </div>

            {/* Info */}
            <div className="flex-1 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    defaultValue={currentUser.name}
                    className="mt-1.5 w-full h-10 px-3 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Email
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 h-10 px-3 rounded-lg bg-secondary/50 border border-border">
                    <Mail className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {currentUser.email}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Localisation
                  </label>
                  <div className="mt-1.5 relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      defaultValue="Paris, France"
                      className="w-full h-10 pl-10 pr-3 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Membre depuis
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 h-10 px-3 rounded-lg bg-secondary/50 border border-border">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {new Date(currentUser.joinedAt).toLocaleDateString(
                        'fr-FR',
                        {
                          year: 'numeric',
                          month: 'long',
                        }
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">
                  Bio
                </label>
                <textarea
                  rows={3}
                  defaultValue="Passionnée par le développement et l'apprentissage continu. Actuellement en formation Data Science."
                  className="mt-1.5 w-full px-3 py-2 rounded-lg bg-secondary border-0 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex justify-end">
                <Button className="btn-primary gap-2">
                  <Save className="w-4 h-4" />
                  Enregistrer
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card-flat p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {learnerStats.completedCourses}
            </p>
            <p className="text-sm text-muted-foreground">Cours terminés</p>
          </div>
          <div className="card-flat p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {learnerStats.hoursLearned}h
            </p>
            <p className="text-sm text-muted-foreground">D'apprentissage</p>
          </div>
          <div className="card-flat p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {certificates.length}
            </p>
            <p className="text-sm text-muted-foreground">Certificats</p>
          </div>
          <div className="card-flat p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {learnerStats.streak}
            </p>
            <p className="text-sm text-muted-foreground">Jours de série</p>
          </div>
        </div>

        {/* Interests */}
        <div className="card-flat p-6">
          <h2 className="font-semibold text-foreground mb-4">
            Centres d'intérêt
          </h2>
          <div className="flex flex-wrap gap-2">
            {[
              'Data Science',
              'Python',
              'Machine Learning',
              'Design UX',
              'React',
              'Cloud',
            ].map((interest) => (
              <span
                key={interest}
                className="px-3 py-1.5 rounded-full bg-accent text-accent-foreground text-sm"
              >
                {interest}
              </span>
            ))}
            <button className="px-3 py-1.5 rounded-full border-2 border-dashed border-border text-muted-foreground text-sm hover:border-primary hover:text-primary transition-colors">
              + Ajouter
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
