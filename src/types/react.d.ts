import 'react';

declare module 'react' {
  export const unstable_ViewTransition: React.ComponentType<{
    name?: string;
    children?: React.ReactNode;
  }> | undefined;
}
