import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "../../../services/supportApi";

function isEmptyResult(data) {
  return data == null || (Array.isArray(data) && data.length === 0);
}

export default function useApiResource(loader) {
  const [resource, setResource] = useState({
    loader: null,
    reloadCount: -1,
    data: null,
    status: "loading",
    error: null,
  });
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(loader)
      .then((data) => {
        if (!active) return;
        setResource({
          loader,
          reloadCount,
          data,
          status: isEmptyResult(data) ? "empty" : "succeeded",
          error: null,
        });
      })
      .catch((error) => {
        if (!active) return;
        setResource({
          loader,
          reloadCount,
          data: null,
          status: "failed",
          error: getApiErrorMessage(error),
        });
      });

    return () => {
      active = false;
    };
  }, [loader, reloadCount]);

  const retry = useCallback(() => {
    setReloadCount((count) => count + 1);
  }, []);

  const isCurrentRequest = resource.loader === loader && resource.reloadCount === reloadCount;
  const currentResource = isCurrentRequest
    ? resource
    : { data: null, status: "loading", error: null };

  return { ...currentResource, retry };
}
