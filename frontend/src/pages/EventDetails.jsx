import { useNavigate, useParams } from "react-router-dom";
import { CalendarDays, MapPin, Users, ArrowLeft } from "lucide-react";

function EventDetails({ events }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const selectedEvent = events.find(function (event) {
    return event.id === Number(id);
  });

  if (!selectedEvent) {
    return (
      <div className="details-page">
        <h2>Event not found</h2>
        <button onClick={() => navigate("/")}>Go Home</button>
      </div>
    );
  }

  return (
    <div className="details-page">
      <button className="back-button" onClick={() => navigate("/")}>
        <ArrowLeft size={18} /> Back to Events
      </button>

      <div className="details-card">
        <img src={selectedEvent.image} alt={selectedEvent.title} />

        <div className="details-content">
          <span className="details-category">
            {selectedEvent.category}
          </span>

          <h1>{selectedEvent.title}</h1>

          <p>
            Join us for an exciting experience. Meet new people,
            learn something valuable, and enjoy this event.
          </p>

          <div className="details-info">
            <p><CalendarDays /> {selectedEvent.date}</p>
            <p><MapPin /> {selectedEvent.location}</p>
            <p><Users /> {selectedEvent.remaining == null ? `${selectedEvent.seats} total seats` : selectedEvent.remaining === 0 ? "Sold out" : `${selectedEvent.remaining} seats available`}</p>
          </div>

          <button
            className="details-register" disabled={selectedEvent.remaining === 0}
            onClick={() => navigate(`/register/${selectedEvent.id}`)}
          >
            {selectedEvent.remaining === 0 ? "Sold out" : "Register for Event"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default EventDetails;