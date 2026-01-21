import { useState } from 'react';
import {
  ChevronLeft,
  Upload,
  Plus,
  Trash2,
  GripVertical,
  Video,
  FileText,
  HelpCircle,
  Save,
  Eye,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
}

interface Lesson {
  id: string;
  title: string;
  type: 'video' | 'quiz' | 'reading';
  duration: string;
}

export default function CreateCourse() {
  const [modules, setModules] = useState<Module[]>([
    {
      id: '1',
      title: 'Introduction',
      lessons: [
        { id: '1-1', title: 'Bienvenue dans le cours', type: 'video', duration: '5 min' },
      ],
    },
  ]);

  const addModule = () => {
    setModules([
      ...modules,
      {
        id: Date.now().toString(),
        title: `Module ${modules.length + 1}`,
        lessons: [],
      },
    ]);
  };

  const addLesson = (moduleId: string) => {
    setModules(
      modules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              lessons: [
                ...m.lessons,
                {
                  id: `${moduleId}-${Date.now()}`,
                  title: 'Nouvelle leçon',
                  type: 'video',
                  duration: '0 min',
                },
              ],
            }
          : m
      )
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              to="/instructor/courses"
              className="p-2 hover:bg-secondary rounded-lg transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-muted-foreground" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Créer un nouveau cours
              </h1>
              <p className="text-muted-foreground mt-1">
                Configurez les détails et le contenu de votre formation.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" className="gap-2">
              <Eye className="w-4 h-4" />
              Aperçu
            </Button>
            <Button className="btn-primary gap-2">
              <Save className="w-4 h-4" />
              Enregistrer
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Info */}
            <div className="card-flat p-6 space-y-4">
              <h2 className="font-semibold text-foreground">
                Informations générales
              </h2>

              <div>
                <label className="text-sm font-medium text-foreground">
                  Titre du cours *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Python pour Data Science"
                  className="mt-1.5 w-full h-11 px-4 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">
                  Description *
                </label>
                <textarea
                  rows={4}
                  placeholder="Décrivez ce que les apprenants vont apprendre..."
                  className="mt-1.5 w-full px-4 py-3 rounded-lg bg-secondary border-0 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Catégorie
                  </label>
                  <select className="mt-1.5 w-full h-11 px-4 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                    <option>Data Science</option>
                    <option>Développement Web</option>
                    <option>Design</option>
                    <option>Marketing</option>
                    <option>Business</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground">
                    Niveau
                  </label>
                  <select className="mt-1.5 w-full h-11 px-4 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                    <option>Débutant</option>
                    <option>Intermédiaire</option>
                    <option>Avancé</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">
                  Tags
                </label>
                <input
                  type="text"
                  placeholder="Python, Machine Learning, Analytics (séparés par des virgules)"
                  className="mt-1.5 w-full h-11 px-4 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {/* Curriculum */}
            <div className="card-flat p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground">
                  Programme du cours
                </h2>
                <Button onClick={addModule} variant="outline" size="sm" className="gap-2">
                  <Plus className="w-4 h-4" />
                  Ajouter un module
                </Button>
              </div>

              <div className="space-y-4">
                {modules.map((module, moduleIdx) => (
                  <div
                    key={module.id}
                    className="border border-border rounded-lg overflow-hidden"
                  >
                    <div className="p-4 bg-secondary/30 flex items-center gap-3">
                      <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab" />
                      <input
                        type="text"
                        value={module.title}
                        onChange={(e) =>
                          setModules(
                            modules.map((m) =>
                              m.id === module.id
                                ? { ...m, title: e.target.value }
                                : m
                            )
                          )
                        }
                        className="flex-1 bg-transparent font-medium text-foreground focus:outline-none"
                      />
                      <span className="text-sm text-muted-foreground">
                        {module.lessons.length} leçon(s)
                      </span>
                      <button className="p-1 hover:bg-secondary rounded transition-colors">
                        <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>

                    <div className="divide-y divide-border">
                      {module.lessons.map((lesson) => (
                        <div
                          key={lesson.id}
                          className="p-4 flex items-center gap-3 hover:bg-secondary/20 transition-colors"
                        >
                          <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab" />
                          <div
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center',
                              lesson.type === 'video' && 'bg-primary/10',
                              lesson.type === 'quiz' && 'bg-warning/10',
                              lesson.type === 'reading' && 'bg-success/10'
                            )}
                          >
                            {lesson.type === 'video' && (
                              <Video className="w-4 h-4 text-primary" />
                            )}
                            {lesson.type === 'quiz' && (
                              <HelpCircle className="w-4 h-4 text-warning" />
                            )}
                            {lesson.type === 'reading' && (
                              <FileText className="w-4 h-4 text-success" />
                            )}
                          </div>
                          <input
                            type="text"
                            value={lesson.title}
                            className="flex-1 bg-transparent text-sm text-foreground focus:outline-none"
                          />
                          <select className="text-xs px-2 py-1 rounded bg-secondary border-0">
                            <option value="video">Vidéo</option>
                            <option value="quiz">Quiz</option>
                            <option value="reading">Lecture</option>
                          </select>
                          <button className="p-1 hover:bg-secondary rounded transition-colors">
                            <Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" />
                          </button>
                        </div>
                      ))}

                      <button
                        onClick={() => addLesson(module.id)}
                        className="w-full p-3 flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary hover:bg-secondary/30 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        Ajouter une leçon
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Thumbnail */}
            <div className="card-flat p-6 space-y-4">
              <h3 className="font-semibold text-foreground">
                Image de couverture
              </h3>
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer">
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  Glissez une image ou cliquez pour upload
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  PNG, JPG jusqu'à 5MB
                </p>
              </div>
            </div>

            {/* Pricing */}
            <div className="card-flat p-6 space-y-4">
              <h3 className="font-semibold text-foreground">Tarification</h3>
              <div>
                <label className="text-sm font-medium text-foreground">
                  Prix (€)
                </label>
                <input
                  type="number"
                  placeholder="0 = Gratuit"
                  className="mt-1.5 w-full h-11 px-4 rounded-lg bg-secondary border-0 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Laissez vide ou 0 pour un cours gratuit.
              </p>
            </div>

            {/* Status */}
            <div className="card-flat p-6 space-y-4">
              <h3 className="font-semibold text-foreground">Publication</h3>
              <div className="space-y-3">
                {['Brouillon', 'En révision', 'Publié'].map((status) => (
                  <label
                    key={status}
                    className="flex items-center gap-3 p-3 rounded-lg bg-secondary/30 cursor-pointer hover:bg-secondary/50 transition-colors"
                  >
                    <input
                      type="radio"
                      name="status"
                      className="w-4 h-4 text-primary"
                      defaultChecked={status === 'Brouillon'}
                    />
                    <span className="text-sm text-foreground">{status}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
