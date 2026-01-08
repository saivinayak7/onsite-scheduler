"use client";

import { useSession, signIn, signOut } from "next-auth/react";
import EventForm from "@/components/EventForm";

export default function Home() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md w-full mx-auto p-6 bg-white rounded-lg shadow-md text-center">
          <h1 className="text-3xl font-bold mb-4 text-gray-800">Onsite Scheduler</h1>
          <p className="text-gray-600 mb-6">
            Sign in with your Google account to create calendar events
          </p>
          <button
            onClick={() => signIn("google")}
            className="bg-blue-600 text-white py-3 px-6 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
          >
            Sign in with Google
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-800">Onsite Scheduler</h1>
            <p className="text-gray-600 mt-1">
              Signed in as {session.user?.email}
            </p>
          </div>
          <button
            onClick={() => signOut()}
            className="bg-gray-600 text-white py-2 px-4 rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors"
          >
            Sign Out
          </button>
        </div>

        <EventForm />
      </div>
    </main>
  );
}
