import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "./app/router";
import { store } from "./app/store";
import { Notifications } from "./shared/notifications";

export function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <Notifications>
          <AppRoutes />
        </Notifications>
      </BrowserRouter>
    </Provider>
  );
}
