import { idParamsSchema, type ServiceDTO } from "@bookly/shared";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Clock3,
  Scissors,
  Search,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiError } from "../../shared/api";
import { formatPrice } from "../../shared/format";
import { ButtonLink, Card, Empty, ErrorState, Field, Loading, PageHeader } from "../../shared/ui";
import { useAuth } from "../auth/authApi";
import { useServiceQuery, useServicesQuery } from "./servicesApi";

function ServiceCard({ service }: { service: ServiceDTO }) {
  return (
    <article className="card service-card">
      <div className="service-card-top">
        <span className="icon-tile">
          <Scissors size={22} aria-hidden />
        </span>
        <span className="duration">
          <Clock3 size={15} aria-hidden /> {service.durationMinutes} min
        </span>
      </div>
      <h3>
        <Link to={`/services/${service.id}`}>{service.name}</Link>
      </h3>
      <p className="service-description">{service.description}</p>
      <div className="service-card-bottom">
        <strong>{formatPrice(service.price)}</strong>
        <Link
          className="text-link"
          to={`/services/${service.id}`}
          aria-label={`View details for ${service.name}`}
        >
          View details <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

function ServiceGrid({ services }: { services: ServiceDTO[] }) {
  return (
    <div className="cards">
      {services.map((service) => (
        <ServiceCard key={service.id} service={service} />
      ))}
    </div>
  );
}

function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-orbit orbit-outer" />
      <div className="art-orbit orbit-inner" />
      <div className="art-spark">✦</div>
      <div className="art-spark art-spark-small">✧</div>
      <div className="art-calendar">
        <div className="art-top">
          <span />
          <span />
        </div>
        <div className="art-week">
          {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
            <span key={i}>{day}</span>
          ))}
        </div>
        <div className="art-days">
          {Array.from({ length: 21 }, (_, i) => (
            <span key={i} className={i === 10 ? "art-selected" : ""}>
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="art-clock">
        <Clock3 size={24} />
      </div>
      <div className="art-check">
        <CalendarCheck size={25} />
      </div>
    </div>
  );
}

const steps = [
  [Scissors, "Find your service", "Compare durations and prices to choose what works for you."],
  [CalendarDays, "Pick a time", "See available appointments and choose a time that fits your day."],
  [
    CalendarCheck,
    "Request your booking",
    "Follow the appointment status and manage changes in My Bookings.",
  ],
] as const;

export function HomePage() {
  const query = useServicesQuery();
  const auth = useAuth();
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-content">
            <h1>
              Your next appointment,
              <br className="hero-break" /> <em>made simple.</em>
            </h1>
            <p>
              Discover professional services, choose a convenient time, and book your next
              appointment in Yerevan.
            </p>
            <div className="actions">
              <ButtonLink to="/services">
                Browse services <ArrowRight size={19} aria-hidden />
              </ButtonLink>
              <a href="#how-it-works" className="button button-secondary">
                How it works <ArrowDown size={17} aria-hidden />
              </a>
            </div>
            {auth.state === "guest" && (
              <p className="hero-account">
                Already booked?{" "}
                <Link className="text-link" to="/login" state={{ returnTo: "/account/bookings" }}>
                  Sign in
                </Link>
              </p>
            )}
          </div>
          <HeroArt />
        </div>
      </section>
      <section className="container section-space" aria-labelledby="featured">
        <div className="section-heading">
          <div>
            <h2 id="featured">Featured services</h2>
            <p className="muted">Find the right fit for your next visit.</p>
          </div>
          <Link to="/services" className="text-link">
            All services <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
        {query.isError ? (
          <ErrorState error={query.error} retry={query.refetch} />
        ) : !query.data ? (
          <Loading count={3} label="Loading featured services" />
        ) : query.data.length ? (
          <ServiceGrid services={query.data.slice(0, 3)} />
        ) : (
          <Empty title="No services available yet">Check back when services are added.</Empty>
        )}
      </section>
      <section className="steps-section" id="how-it-works">
        <div className="container section-space">
          <div className="section-heading">
            <h2>How it works</h2>
          </div>
          <div className="cards">
            {steps.map(([Icon, title, description]) => (
              <div className="step" key={title}>
                <span className="icon-tile">
                  <Icon size={22} aria-hidden />
                </span>
                <h3>{title}</h3>
                <p className="muted">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ServicesPage() {
  const query = useServicesQuery();
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  const filtered = query.data?.filter((service) =>
    `${service.name} ${service.description}`.toLocaleLowerCase().includes(term),
  );
  return (
    <div className="container page">
      <PageHeader
        title="Services"
        description="Explore available services and find a time that works for you."
      />
      {query.data && query.data.length > 0 && (
        <div className="catalog-search">
          <Field label="Search services">
            {(props) => (
              <div className="search-control">
                <Search size={18} aria-hidden />
                <input
                  {...props}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by name or description"
                />
              </div>
            )}
          </Field>
        </div>
      )}
      {query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !filtered ? (
        <Loading label="Loading services" count={3} />
      ) : filtered.length ? (
        <ServiceGrid services={filtered} />
      ) : (
        <Empty title={term ? "No matching services" : "No services available yet"}>
          {term ? "Try another search." : "Check back when the catalog is updated."}
        </Empty>
      )}
    </div>
  );
}

export function ServiceDetailsPage() {
  const { id } = useParams();
  const valid = idParamsSchema.safeParse({ id });
  const query = useServiceQuery(valid.success ? valid.data.id : skipToken);
  const auth = useAuth();
  const service = query.currentData;
  return (
    <div className="container page">
      <Link className="text-link back-link" to="/services">
        <ArrowLeft size={17} aria-hidden /> All services
      </Link>
      {!valid.success || (query.isError && apiError(query.error).status === 404) ? (
        <Empty title="Service unavailable">Explore the catalog for other appointments.</Empty>
      ) : query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !service ? (
        <Loading label="Loading service" />
      ) : (
        <div className="split-layout">
          <Card className="detail-card">
            <span className="icon-tile">
              <Scissors size={26} aria-hidden />
            </span>
            <PageHeader title={service.name} />
            <p className="detail-description">{service.description}</p>
          </Card>
          <Card className="summary stack">
            <h2>Appointment details</h2>
            <div className="summary-line">
              <span>
                <Clock3 size={17} aria-hidden /> Duration
              </span>
              <strong>{service.durationMinutes} min</strong>
            </div>
            <div className="summary-line">
              <span>Price</span>
              <strong>{formatPrice(service.price)}</strong>
            </div>
            {auth.state === "authenticated" && auth.user.role === "ADMIN" ? (
              <p className="muted">Appointments can be booked from a customer account.</p>
            ) : (
              <ButtonLink to={`/book/${service.id}`}>
                Choose a time <CalendarClock size={18} aria-hidden />
              </ButtonLink>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
