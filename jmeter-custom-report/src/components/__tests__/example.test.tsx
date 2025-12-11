import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

describe('Example Test', () => {
    it('should render a simple div', () => {
        render(<div data-testid="test-div">Hello World</div>);
        const element = screen.getByTestId('test-div');
        expect(element).toBeInTheDocument();
        expect(element).toHaveTextContent('Hello World');
    });
});
