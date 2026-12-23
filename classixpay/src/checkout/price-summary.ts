// classixpay - Transparência total de preços em checkout
// Conforme CDC Art. 6º, IX - Facilidade de comparação de preços

export const PriceSummary = ({
  subtotal,
  shipping,
  taxes,
  total
}: {
  subtotal: string;
  shipping: string;
  taxes: string;
  total: string;
}) => {
  return (
    <div className="price-summary">
      <h4>Resumo do Pedido</h4>
      <div>
        <span>Subtotal:</span>
        <span>{subtotal}</span>
      </div>
      <div>
        <span>Frete:</span>
        <span>{shipping}</span>
      </div>
      <div>
        <span>Impostos:</span>
        <span>{taxes}</span>
      </div>
      <hr />
      <div className="total-section">
        <span>Total:</span>
        <strong>{total}</strong>
      </div>
    </div>
  );
};