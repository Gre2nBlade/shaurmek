import React, { useEffect, useState } from 'react';
import { formatQty, formatUnit, useApp } from '../store/AppContext';
import type { Dish, ProductCategory, Unit } from '../types/inventory';
import { IconPlus, IconTrash } from '../components/icons/AppIcons';
import { CustomSelect } from '../components/ui/CustomSelect';
import { NumberStepperInput } from '../components/ui/NumberStepperInput';

export const CatalogPage: React.FC = () => {
  const { dishes, products, dishAvailabilities, saveDish, addProduct } = useApp();
  const [tab, setTab] = useState<'dishes' | 'ingredients'>('dishes');
  const [selectedDishId, setSelectedDishId] = useState<string>(dishes[0]?.id ?? '');
  const [draftDish, setDraftDish] = useState<Dish | null>(null);
  const [newProdOpen, setNewProdOpen] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState<ProductCategory>('ADDONS');
  const [newProdUnit, setNewProdUnit] = useState<Unit>('g');
  const [newProdShelf, setNewProdShelf] = useState(24);
  const [newProdWarn, setNewProdWarn] = useState(6);
  const [newProdMin, setNewProdMin] = useState(1000);

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const availMap = new Map(dishAvailabilities.map((d) => [d.dish.id, d]));

  useEffect(() => {
    if (!selectedDishId && dishes.length > 0) {
      setSelectedDishId(dishes[0].id);
      return;
    }
    const found = dishes.find((d) => d.id === selectedDishId);
    if (found) {
      setDraftDish({
        ...found,
        ingredients: found.ingredients.map((i) => ({ ...i })),
      });
    }
  }, [selectedDishId, dishes]);

  const handleNewDish = async () => {
    const newId = `d-${Date.now()}`;
    const blank: Dish = {
      id: newId,
      name: 'Новое блюдо',
      price: 300,
      isActive: true,
      ingredients: [{ productId: products[0]?.id || 'p-chicken', quantity: 100 }],
    };
    const saved = await saveDish(blank);
    setSelectedDishId(saved?.id ?? newId);
  };

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;
    addProduct({
      sku: `CUSTOM-${Date.now().toString().slice(-4)}`,
      name: newProdName.trim(),
      category: newProdCat,
      unit: newProdUnit,
      defaultShelfLifeHours: newProdShelf,
      expiryWarningHours: newProdWarn,
      minStockThreshold: newProdMin,
    });
    setNewProdName('');
    setNewProdOpen(false);
  };

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* 2 Tabs */}
      <div role="tablist" aria-label="Справочники" className="inline-flex items-center gap-xs p-xs bg-surface-muted border border-border-subtle rounded-lg w-fit">
        <button
          role="tab"
          aria-selected={tab === 'dishes'}
          onClick={() => setTab('dishes')}
          className={`px-md py-sm rounded-md text-[14px] font-semibold cursor-pointer ${
            tab === 'dishes'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Блюда и техкарты
        </button>
        <button
          role="tab"
          aria-selected={tab === 'ingredients'}
          onClick={() => setTab('ingredients')}
          className={`px-md py-sm rounded-md text-[14px] font-semibold cursor-pointer ${
            tab === 'ingredients'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Ингредиенты
        </button>
      </div>

      {tab === 'dishes' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
          {/* Dishes Table */}
          <section className="xl:col-span-7 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
            <header className="flex flex-wrap items-center justify-between gap-sm">
              <h2 className="text-[18px] font-semibold text-foreground-primary">Блюда меню ({dishes.length})</h2>
              <button
                type="button"
                onClick={handleNewDish}
                className="touch-press inline-flex items-center gap-xs h-[36px] px-md rounded-lg bg-primary text-surface-card text-[13px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <IconPlus size={14} />
                <span>Новое блюдо</span>
              </button>
            </header>

            <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
              <div className="w-full overflow-x-auto table-scroll">
                <table className="w-full text-left border-collapse min-w-[460px]">
                <thead className="bg-surface-muted border-b border-border-subtle">
                  <tr>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Блюдо</th>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Цена</th>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ингредиентов</th>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {dishes.map((d) => {
                    const av = availMap.get(d.id);
                    const isSelected = d.id === selectedDishId;
                    return (
                      <tr
                        key={d.id}
                        onClick={() => setSelectedDishId(d.id)}
                        className={`cursor-pointer hover:bg-surface-muted/60 ${isSelected ? 'bg-surface-muted' : ''}`}
                      >
                        <td className="py-sm px-md text-[14px] font-semibold text-foreground-primary">{d.name}</td>
                        <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                          {d.price} ₽
                        </td>
                        <td className="py-sm px-md font-mono text-[13px] text-foreground-secondary tabular-nums whitespace-nowrap">
                          {d.ingredients.length}
                        </td>
                        <td className="py-sm px-md whitespace-nowrap">
                          <span
                            className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm text-[12px] font-medium ${
                              av?.inStoplist
                                ? 'bg-status-critical-bg text-status-critical'
                                : 'bg-status-fresh-bg text-status-fresh'
                            }`}
                          >
                            {av?.inStoplist ? 'Стоп-лист' : 'Активно'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </section>

          {/* Techcard Builder */}
          {draftDish && (
            <section className="xl:col-span-5 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
              <header className="flex items-start justify-between gap-sm">
                <div className="flex flex-col gap-xs flex-1">
                  <h2 className="text-[18px] font-semibold text-foreground-primary">Конструктор техкарты</h2>
                  <p className="text-[13px] text-foreground-secondary">
                    {draftDish.name} · расход на 1 порцию
                  </p>
                </div>
                <span className="font-mono text-[15px] font-semibold text-foreground-primary tabular-nums shrink-0">
                  {draftDish.price} ₽
                </span>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
                <input
                  type="text"
                  aria-label="Название блюда"
                  value={draftDish.name}
                  onChange={(e) => setDraftDish({ ...draftDish, name: e.target.value })}
                  className="sm:col-span-2 h-[40px] px-md rounded-md bg-surface-card border border-border-strong text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
                />
                <NumberStepperInput
                  ariaLabel="Цена блюда"
                  min={1}
                  step={10}
                  unit="₽"
                  value={draftDish.price}
                  onChange={(next) => setDraftDish({ ...draftDish, price: next })}
                  className="sm:col-span-1 w-full"
                />
              </div>

              <div className="flex flex-col gap-sm">
                {draftDish.ingredients.map((ing, idx) => {
                  const prod = prodMap.get(ing.productId);
                  return (
                    <div
                      key={idx}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-sm p-sm rounded-lg bg-surface-muted border border-border-subtle"
                    >
                      <CustomSelect
                        size="sm"
                        ariaLabel="Ингредиент техкарты"
                        value={ing.productId}
                        options={products.map((p) => ({ value: p.id, label: p.name }))}
                        onChange={(nextVal) =>
                          setDraftDish({
                            ...draftDish,
                            ingredients: draftDish.ingredients.map((item, i) =>
                              i === idx ? { ...item, productId: nextVal } : item
                            ),
                          })
                        }
                        className="flex-1 min-w-[160px]"
                      />

                      <div className="flex items-center gap-xs shrink-0">
                        <NumberStepperInput
                          size="sm"
                          ariaLabel="Количество ингредиента"
                          min={1}
                          step={prod?.unit === 'pcs' ? 1 : 5}
                          unit={prod ? formatUnit(prod.unit) : 'г'}
                          value={ing.quantity}
                          onChange={(nextQty) =>
                            setDraftDish({
                              ...draftDish,
                              ingredients: draftDish.ingredients.map((item, i) =>
                                i === idx ? { ...item, quantity: nextQty } : item
                              ),
                            })
                          }
                          className="w-[140px]"
                        />
                        <button
                          type="button"
                          disabled={draftDish.ingredients.length === 1}
                          onClick={() =>
                            setDraftDish({
                              ...draftDish,
                              ingredients: draftDish.ingredients.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label="Удалить ингредиент"
                          className="w-8 h-8 rounded-md flex items-center justify-center text-foreground-secondary hover:text-status-critical disabled:opacity-40 cursor-pointer"
                        >
                          <IconTrash size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <footer className="flex items-center justify-between pt-sm gap-sm">
                <button
                  type="button"
                  onClick={() =>
                    setDraftDish({
                      ...draftDish,
                      ingredients: [
                        ...draftDish.ingredients,
                        { productId: products[0]?.id || 'p-chicken', quantity: 50 },
                      ],
                    })
                  }
                  className="h-[40px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
                >
                  + Ингредиент
                </button>
                <button
                  type="button"
                  onClick={() => saveDish(draftDish)}
                  className="h-[40px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  Сохранить техкарту
                </button>
              </footer>
            </section>
          )}
        </div>
      ) : (
        /* TAB 2: Ingredients Directory */
        <div className="flex flex-col gap-lg min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <h2 className="text-[18px] font-semibold text-foreground-primary">
              Справочник ингредиентов ({products.length})
            </h2>
            <button
              type="button"
              onClick={() => setNewProdOpen(!newProdOpen)}
              className="touch-press inline-flex items-center justify-center gap-xs h-[40px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <IconPlus size={14} />
              <span>Добавить продукт</span>
            </button>
          </div>

          {newProdOpen && (
            <form
              onSubmit={handleAddProduct}
              className="bg-surface-card border border-border-subtle rounded-xl p-lg grid grid-cols-1 sm:grid-cols-12 gap-md items-end"
            >
              <label className="sm:col-span-3 flex flex-col gap-xs">
                <span className="text-[12px] text-foreground-secondary">Название</span>
                <input
                  type="text"
                  required
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="Например, Халапеньо"
                  className="h-[40px] px-md rounded-md bg-surface-card border border-border-strong text-[14px] focus:outline-none focus:border-primary"
                />
              </label>
              <div className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-[12px] text-foreground-secondary">Категория</span>
                <CustomSelect
                  ariaLabel="Категория продукта"
                  value={newProdCat}
                  options={[
                    { value: 'MEAT', label: 'Мясо' },
                    { value: 'VEGETABLES', label: 'Овощи' },
                    { value: 'SAUCES', label: 'Соусы' },
                    { value: 'BAKERY', label: 'Выпечка' },
                    { value: 'ADDONS', label: 'Добавки' },
                  ]}
                  onChange={(v) => setNewProdCat(v as ProductCategory)}
                  className="w-full"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-[12px] text-foreground-secondary">Ед. изм.</span>
                <CustomSelect
                  ariaLabel="Единица измерения"
                  value={newProdUnit}
                  options={[
                    { value: 'g', label: 'г' },
                    { value: 'ml', label: 'мл' },
                    { value: 'pcs', label: 'шт' },
                  ]}
                  onChange={(v) => setNewProdUnit(v as Unit)}
                  className="w-full"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-[12px] text-foreground-secondary">Срок (ч)</span>
                <NumberStepperInput
                  ariaLabel="Срок хранения в часах"
                  min={1}
                  step={6}
                  unit="ч"
                  value={newProdShelf}
                  onChange={setNewProdShelf}
                  className="w-full"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-[12px] text-foreground-secondary">Мин. порог</span>
                <NumberStepperInput
                  ariaLabel="Минимальный порог остатка"
                  min={1}
                  step={newProdUnit === 'pcs' ? 5 : 100}
                  unit={formatUnit(newProdUnit)}
                  value={newProdMin}
                  onChange={setNewProdMin}
                  className="w-full"
                />
              </div>
              <button
                type="submit"
                className="sm:col-span-1 h-[40px] px-md rounded-lg bg-primary text-surface-card text-[13px] font-semibold cursor-pointer hover:opacity-90"
              >
                Создать
              </button>
            </form>
          )}

          <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
            <div className="w-full overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse min-w-[620px]">
              <thead className="bg-surface-muted border-b border-border-subtle">
                <tr>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Продукт</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ед. изм.</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Стандартный срок</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Порог «скоро»</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Мин. остаток</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-sm px-md text-[14px] font-semibold text-foreground-primary">{p.name}</td>
                    <td className="py-sm px-md font-mono text-[13px] text-foreground-secondary whitespace-nowrap">
                      {formatUnit(p.unit)}
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                      {p.defaultShelfLifeHours} ч
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] text-status-expiring tabular-nums whitespace-nowrap">
                      {p.expiryWarningHours} ч
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                      {formatQty(p.minStockThreshold, p.unit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
