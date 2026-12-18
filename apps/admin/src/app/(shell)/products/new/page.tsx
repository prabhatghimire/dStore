'use client';

import { ProductForm } from '@/components/ProductForm';
import { PageHeader } from '@/components/ui';

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        back={{ href: '/products', label: 'Back to products' }}
        title="New product"
        subtitle="Add a product to the wholesale catalogue"
      />
      <ProductForm />
    </>
  );
}
