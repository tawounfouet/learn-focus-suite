import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import LearnerDashboard from "./pages/LearnerDashboard";
import InstructorDashboard from "./pages/InstructorDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Catalog from "./pages/Catalog";
import CourseDetail from "./pages/CourseDetail";
import LessonPage from "./pages/LessonPage";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import CreateCourse from "./pages/instructor/CreateCourse";
import InstructorMyCourses from "./pages/instructor/MyCourses";
import InstructorStudents from "./pages/instructor/Students";
import InstructorAnalytics from "./pages/instructor/Analytics";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Learner Routes */}
          <Route path="/" element={<LearnerDashboard />} />
          <Route path="/my-courses" element={<LearnerDashboard />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/certificates" element={<LearnerDashboard />} />
          
          {/* Instructor Routes */}
          <Route path="/instructor" element={<InstructorDashboard />} />
          <Route path="/instructor/courses" element={<InstructorMyCourses />} />
          <Route path="/instructor/courses/create" element={<CreateCourse />} />
          <Route path="/instructor/courses/:id/edit" element={<CreateCourse />} />
          <Route path="/instructor/students" element={<InstructorStudents />} />
          <Route path="/instructor/analytics" element={<InstructorAnalytics />} />
          
          {/* Admin Routes */}
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<AdminDashboard />} />
          <Route path="/admin/courses" element={<AdminDashboard />} />
          <Route path="/admin/reports" element={<AdminDashboard />} />
          
          {/* Course Routes */}
          <Route path="/course/:id" element={<CourseDetail />} />
          <Route path="/lesson/:id" element={<LessonPage />} />
          
          {/* User Routes */}
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/help" element={<Settings />} />
          
          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
