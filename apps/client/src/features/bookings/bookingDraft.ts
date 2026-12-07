import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface BookingDraft {
  serviceId: string | null;
  date: string | null;
  slotId: string | null;
}

const initialState: BookingDraft = { serviceId: null, date: null, slotId: null };

const draft = createSlice({
  name: "bookingDraft",
  initialState,
  reducers: {
    selectService(state, { payload }: PayloadAction<string>) {
      if (state.serviceId !== payload) return { ...initialState, serviceId: payload };
    },
    selectDate(state, { payload }: PayloadAction<string>) {
      if (state.date !== payload) {
        state.date = payload;
        state.slotId = null;
      }
    },
    selectSlot(state, { payload }: PayloadAction<string | null>) {
      state.slotId = payload;
    },
    resetBookingDraft: () => initialState,
  },
});

export const { selectService, selectDate, selectSlot, resetBookingDraft } = draft.actions;
export const bookingDraft = draft.reducer;
