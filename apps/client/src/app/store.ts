import { configureStore, type Middleware } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { authApi } from "../features/auth/authApi";
import { bookingDraft, resetBookingDraft } from "../features/bookings/bookingDraft";
import { api, apiError } from "../shared/api";

const clearChangedSession: Middleware<object, { api: ReturnType<typeof api.reducer> }> =
  ({ dispatch, getState }) =>
  (next) =>
  (action) => {
    if (authApi.endpoints.logout.matchFulfilled(action)) {
      const result = next(action);
      dispatch(resetBookingDraft());
      dispatch(api.util.resetApiState());
      return result;
    }
    if (
      !authApi.endpoints.me.matchFulfilled(action) &&
      !authApi.endpoints.me.matchRejected(action)
    ) {
      return next(action);
    }
    const previous = authApi.endpoints.me.select()(getState());
    const result = next(action);
    const current = authApi.endpoints.me.select()(getState());
    if (previous.data && current.requestId === action.meta.requestId) {
      const expired = current.isError && apiError(current.error).status === 401;
      const switched = current.isSuccess && previous.data.id !== current.data?.id;
      if (expired || switched) {
        dispatch(resetBookingDraft());
        dispatch(api.util.resetApiState());
      }
    }
    return result;
  };

export const createStore = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer, bookingDraft },
    middleware: (defaults) => defaults().concat(clearChangedSession, api.middleware),
    devTools: false,
  });

export const store = createStore();
setupListeners(store.dispatch);
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
