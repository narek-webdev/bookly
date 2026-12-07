import { loginSchema, registerSchema, type LoginDTO, type RegisterDTO } from "@bookly/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarCheck, Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../app/store";
import { api } from "../../shared/api";
import { applyFieldErrors } from "../../shared/forms";
import { useNotify } from "../../shared/notifications";
import { Button, Card, Field, InlineError } from "../../shared/ui";
import { resetBookingDraft } from "../bookings/bookingDraft";
import { authApi, useLoginMutation, useRegisterMutation } from "./authApi";

function PasswordInput(props: ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-control">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
      </button>
    </div>
  );
}

function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="auth-shell">
      <Card className="auth-card">
        <span className="icon-tile">
          <CalendarCheck size={24} aria-hidden />
        </span>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
        {children}
      </Card>
    </div>
  );
}

export function LoginPage() {
  const { state } = useLocation();
  const dispatch = useAppDispatch();
  const notify = useNotify();
  const [login] = useLoginMutation();
  const [failure, setFailure] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginDTO>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: typeof state?.email === "string" ? state.email : "", password: "" },
  });
  const submit = handleSubmit(async (data) => {
    setFailure("");
    try {
      await login(data).unwrap();
      dispatch(resetBookingDraft());
      dispatch(api.util.resetApiState());
      await dispatch(
        authApi.endpoints.me.initiate(undefined, { subscribe: false, forceRefetch: true }),
      ).unwrap();
      notify("Signed in.");
    } catch (error) {
      const message = applyFieldErrors(error, ["email", "password"], setError).message;
      setFailure(message);
      notify(message, "error");
    }
  });
  return (
    <AuthCard title="Welcome back" description="Sign in to manage your appointments.">
      <form className="stack" onSubmit={submit} noValidate>
        <Field label="Email" error={errors.email?.message}>
          {(props) => <input {...props} {...register("email")} type="email" autoComplete="email" />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(props) => (
            <PasswordInput {...props} {...register("password")} autoComplete="current-password" />
          )}
        </Field>
        <InlineError>{failure}</InlineError>
        <Button type="submit" busy={isSubmitting}>
          Sign in
        </Button>
      </form>
      <p className="muted text-sm">
        New to Bookly?{" "}
        <Link className="text-link" to="/register" state={{ returnTo: state?.returnTo }}>
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const notify = useNotify();
  const [registerUser] = useRegisterMutation();
  const [failure, setFailure] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterDTO>({ resolver: zodResolver(registerSchema) });
  const submit = handleSubmit(async (data) => {
    setFailure("");
    try {
      await registerUser(data).unwrap();
      notify("Account created. You can sign in now.");
      navigate("/login", {
        replace: true,
        state: { email: data.email, returnTo: state?.returnTo },
      });
    } catch (error) {
      const result = applyFieldErrors(
        error,
        ["firstName", "lastName", "email", "password"],
        setError,
      );
      if (result.code === "EMAIL_ALREADY_EXISTS") setError("email", { message: result.message });
      setFailure(result.message);
      notify(result.message, "error");
    }
  });
  return (
    <AuthCard
      title="Create your account"
      description="Book appointments and keep track of them in one place."
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="First name" error={errors.firstName?.message}>
            {(props) => <input {...props} {...register("firstName")} autoComplete="given-name" />}
          </Field>
          <Field label="Last name" error={errors.lastName?.message}>
            {(props) => <input {...props} {...register("lastName")} autoComplete="family-name" />}
          </Field>
        </div>
        <Field label="Email" error={errors.email?.message}>
          {(props) => <input {...props} {...register("email")} type="email" autoComplete="email" />}
        </Field>
        <Field label="Password" hint="Use at least 8 characters." error={errors.password?.message}>
          {(props) => (
            <PasswordInput {...props} {...register("password")} autoComplete="new-password" />
          )}
        </Field>
        <InlineError>{failure}</InlineError>
        <Button type="submit" busy={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="muted text-sm">
        Already have an account?{" "}
        <Link className="text-link" to="/login" state={{ returnTo: state?.returnTo }}>
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
